import { DOCUMENT_CATEGORIES, type DocumentCategory } from '@agora/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ExternalLink,
  FileText,
  FolderOpen,
  Image as ImageIcon,
  Trash2,
  Upload,
} from 'lucide-react';
import { useRef, useState } from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { useAuth } from '@/contexts/AuthContext';
import {
  ApiError,
  deleteDocument,
  fetchDocumentPresignedUrls,
  fetchDocuments,
  uploadDocument,
} from '@/lib/api';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function DocumentsPage() {
  const { activeOrgId, effectiveRole } = useAuth();
  const queryClient = useQueryClient();

  const canUpload =
    effectiveRole === 'ORG_ADMIN' || effectiveRole === 'VOCALIA' || effectiveRole === 'SUPER_ADMIN';
  const canDelete = effectiveRole === 'ORG_ADMIN' || effectiveRole === 'SUPER_ADMIN';

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<DocumentCategory>('COMUNICADO');
  const [isPublicToMembers, setIsPublicToMembers] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState<DocumentCategory | 'ALL'>('ALL');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [thumbPreviews, setThumbPreviews] = useState<Record<string, string>>({});
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const docsQuery = useQuery({
    queryKey: ['documents', activeOrgId, selectedCategory],
    queryFn: () =>
      fetchDocuments(activeOrgId!, selectedCategory === 'ALL' ? undefined : selectedCategory),
    enabled: Boolean(activeOrgId),
  });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['documents', activeOrgId] });

  const uploadMutation = useMutation({
    mutationFn: async () => {
      if (!file) throw new Error('Selecciona un archivo.');
      const formData = new FormData();
      formData.append('title', title.trim());
      if (description.trim()) formData.append('description', description.trim());
      formData.append('category', category);
      formData.append('isPublicToMembers', String(isPublicToMembers));
      formData.append('file', file);
      return uploadDocument(activeOrgId!, formData);
    },
    onSuccess: async () => {
      setTitle('');
      setDescription('');
      setIsPublicToMembers(true);
      setFile(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      setErrorMsg(null);
      await invalidate();
    },
    onError: (err) =>
      setErrorMsg(err instanceof ApiError ? err.message : 'Error al subir el documento.'),
  });

  const deleteMutation = useMutation({
    mutationFn: (documentId: string) => deleteDocument(activeOrgId!, documentId),
    onSuccess: async () => {
      setConfirmDeleteId(null);
      setErrorMsg(null);
      await invalidate();
    },
    onError: (err) =>
      setErrorMsg(err instanceof ApiError ? err.message : 'No se pudo eliminar el documento.'),
  });

  const handleOpenPresigned = async (documentId: string) => {
    setErrorMsg(null);
    try {
      const urls = await fetchDocumentPresignedUrls(activeOrgId!, documentId);
      if (urls.thumbnailUrl) {
        setThumbPreviews((prev) => ({ ...prev, [documentId]: urls.thumbnailUrl! }));
      }
      window.open(urls.downloadUrl, '_blank', 'noopener,noreferrer');
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'No se pudo obtener la URL prefirmada.');
    }
  };

  const handleLoadThumbnail = async (documentId: string) => {
    try {
      const urls = await fetchDocumentPresignedUrls(activeOrgId!, documentId);
      if (urls.thumbnailUrl) {
        setThumbPreviews((prev) => ({ ...prev, [documentId]: urls.thumbnailUrl! }));
      }
    } catch {
      // Ignore preview failure.
    }
  };

  const documents = docsQuery.data ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">
          Repositorio Documental (S3 / MinIO)
        </h1>
        <p className="text-sm text-muted-foreground">
          Almacenamiento en MinIO con optimización y miniaturas WebP (Sharp), integridad SHA-256 y
          descarga mediante presigned URLs.
        </p>
      </div>

      {errorMsg && (
        <p className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
          {errorMsg}
        </p>
      )}

      {canUpload && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Upload className="h-4 w-4 text-primary" />
              Subir documento o afiche
            </CardTitle>
            <CardDescription>
              Formatos permitidos: PDF, PNG, JPG, WEBP, TXT, DOCX, XLSX (máx. 10 MB).
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                uploadMutation.mutate();
              }}
              className="grid gap-4 sm:grid-cols-2"
            >
              <div className="space-y-1.5">
                <Label htmlFor="docTitle">Título</Label>
                <Input
                  id="docTitle"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ej. Presupuesto Semestral 2026"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="docCategory">Categoría</Label>
                <Select
                  id="docCategory"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as DocumentCategory)}
                >
                  {DOCUMENT_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="docDesc">Descripción (opcional)</Label>
                <Input
                  id="docDesc"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="docFile">Archivo</Label>
                <Input
                  ref={fileInputRef}
                  id="docFile"
                  type="file"
                  onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                  required
                />
              </div>

              <div className="sm:col-span-2">
                <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isPublicToMembers}
                    onChange={(e) => setIsPublicToMembers(e.target.checked)}
                    className="h-4 w-4 rounded border-input accent-primary"
                  />
                  Visible para todos los miembros del CEE (desmarcar para uso interno de directiva)
                </label>
              </div>

              <div className="sm:col-span-2">
                <Button type="submit" disabled={!file || uploadMutation.isPending}>
                  {uploadMutation.isPending ? 'Subiendo a MinIO...' : 'Subir documento'}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <Button
          size="sm"
          variant={selectedCategory === 'ALL' ? 'default' : 'outline'}
          onClick={() => setSelectedCategory('ALL')}
        >
          Todas
        </Button>
        {DOCUMENT_CATEGORIES.map((cat) => (
          <Button
            key={cat}
            size="sm"
            variant={selectedCategory === cat ? 'default' : 'outline'}
            onClick={() => setSelectedCategory(cat)}
          >
            {cat}
          </Button>
        ))}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {documents.map((doc) => (
          <Card key={doc.id} className="flex flex-col justify-between">
            <CardHeader className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <Badge variant="secondary">{doc.category}</Badge>
                <span className="text-xs text-muted-foreground">{formatBytes(doc.sizeBytes)}</span>
              </div>
              <CardTitle className="flex items-start gap-2 text-base">
                {doc.hasThumbnail ? (
                  <ImageIcon className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                ) : (
                  <FileText className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                )}
                <span>{doc.title}</span>
              </CardTitle>
              {doc.description && <CardDescription>{doc.description}</CardDescription>}
            </CardHeader>

            <CardContent className="space-y-3">
              {doc.hasThumbnail && thumbPreviews[doc.id] && (
                <img
                  src={thumbPreviews[doc.id]}
                  alt={doc.title}
                  className="max-h-40 w-full rounded-lg border object-cover"
                  onError={() =>
                    setThumbPreviews((prev) => {
                      const next = { ...prev };
                      delete next[doc.id];
                      return next;
                    })
                  }
                />
              )}

              <div className="space-y-1 text-xs text-muted-foreground">
                <p className="truncate font-mono">{doc.fileName}</p>
                <p className="truncate font-mono">SHA-256: {doc.sha256.slice(0, 20)}...</p>
                <p>Subido por {doc.uploadedByName}</p>
              </div>

              <div className="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  className="flex-1"
                  onClick={() => void handleOpenPresigned(doc.id)}
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Abrir (Presigned URL)
                </Button>

                {doc.hasThumbnail && !thumbPreviews[doc.id] && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => void handleLoadThumbnail(doc.id)}
                  >
                    Ver miniatura
                  </Button>
                )}

                {canDelete && confirmDeleteId !== doc.id && (
                  <Button
                    variant="ghost"
                    size="icon"
                    disabled={deleteMutation.isPending}
                    onClick={() => setConfirmDeleteId(doc.id)}
                    aria-label="Eliminar documento"
                  >
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                )}

                {canDelete && confirmDeleteId === doc.id && (
                  <div className="flex items-center gap-1.5">
                    <Button
                      variant="destructive"
                      size="sm"
                      disabled={deleteMutation.isPending}
                      onClick={() => deleteMutation.mutate(doc.id)}
                    >
                      Confirmar
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={deleteMutation.isPending}
                      onClick={() => setConfirmDeleteId(null)}
                    >
                      Cancelar
                    </Button>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        ))}

        {!docsQuery.isLoading && documents.length === 0 && (
          <Card className="md:col-span-2">
            <CardContent className="flex flex-col items-center gap-2 py-8 text-sm text-muted-foreground">
              <FolderOpen className="h-6 w-6" />
              <span>No hay documentos cargados aún en este Centro de Estudiantes.</span>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
