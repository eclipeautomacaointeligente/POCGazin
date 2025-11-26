import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useAuth, getAuthHeaders } from "@/lib/auth-context";
import { queryClient } from "@/lib/queryClient";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { Plus, FileText, Trash2, Edit, Code, RefreshCw, Download } from "lucide-react";
import type { MessageTemplate, Channel } from "@shared/schema";

export default function TemplatesPage() {
  const { apiKey } = useAuth();
  const { toast } = useToast();
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isSyncOpen, setIsSyncOpen] = useState(false);
  const [selectedChannelId, setSelectedChannelId] = useState<string>("");
  const [editingTemplate, setEditingTemplate] = useState<MessageTemplate | null>(null);
  
  const [formData, setFormData] = useState({
    name: "",
    templateCode: "",
    category: "UTILITY" as "UTILITY" | "MARKETING" | "AUTHENTICATION",
    language: "pt_BR",
    content: "",
    variableCount: 0,
  });

  const { data: templatesData, isLoading } = useQuery<{ data: MessageTemplate[] }>({
    queryKey: ['/api/v1/templates'],
    enabled: !!apiKey,
  });

  const { data: channelsData } = useQuery<{ data: Channel[] }>({
    queryKey: ['/api/v1/channels'],
    enabled: !!apiKey,
  });

  const templates = templatesData?.data || [];
  const channels = channelsData?.data || [];

  const createMutation = useMutation({
    mutationFn: async (data: typeof formData) => {
      const response = await fetch('/api/v1/templates', {
        method: 'POST',
        body: JSON.stringify(data),
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders(apiKey),
        },
      });
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || 'Erro ao criar template');
      }
      return response.json();
    },
    onSuccess: () => {
      toast({
        title: "Template criado",
        description: "Template criado com sucesso!",
      });
      setIsCreateOpen(false);
      resetForm();
      queryClient.invalidateQueries({ queryKey: ['/api/v1/templates'] });
    },
    onError: (error: any) => {
      toast({
        title: "Erro",
        description: error.message || "Não foi possível criar o template",
        variant: "destructive",
      });
    },
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: Partial<typeof formData> }) => {
      const response = await fetch(`/api/v1/templates/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders(apiKey),
        },
      });
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || 'Erro ao atualizar template');
      }
      return response.json();
    },
    onSuccess: () => {
      toast({
        title: "Template atualizado",
        description: "Template atualizado com sucesso!",
      });
      setEditingTemplate(null);
      resetForm();
      queryClient.invalidateQueries({ queryKey: ['/api/v1/templates'] });
    },
    onError: (error: any) => {
      toast({
        title: "Erro",
        description: error.message || "Não foi possível atualizar o template",
        variant: "destructive",
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const response = await fetch(`/api/v1/templates/${id}`, {
        method: 'DELETE',
        headers: getAuthHeaders(apiKey),
      });
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || 'Erro ao excluir template');
      }
      return response.json();
    },
    onSuccess: () => {
      toast({
        title: "Template excluído",
        description: "Template excluído com sucesso!",
      });
      queryClient.invalidateQueries({ queryKey: ['/api/v1/templates'] });
    },
    onError: (error: any) => {
      toast({
        title: "Erro",
        description: error.message || "Não foi possível excluir o template",
        variant: "destructive",
      });
    },
  });

  const syncMutation = useMutation({
    mutationFn: async (channelId: string) => {
      const response = await fetch('/api/v1/templates/sync', {
        method: 'POST',
        body: JSON.stringify({ channelId }),
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders(apiKey),
        },
      });
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || 'Erro ao sincronizar templates');
      }
      return response.json();
    },
    onSuccess: (data) => {
      toast({
        title: "Templates sincronizados",
        description: data.message || `${data.data?.created || 0} templates importados da Meta`,
      });
      setIsSyncOpen(false);
      setSelectedChannelId("");
      queryClient.invalidateQueries({ queryKey: ['/api/v1/templates'] });
    },
    onError: (error: any) => {
      toast({
        title: "Erro ao sincronizar",
        description: error.message || "Não foi possível sincronizar templates da Meta",
        variant: "destructive",
      });
    },
  });

  const handleSync = () => {
    if (!selectedChannelId) {
      toast({
        title: "Selecione um canal",
        description: "Escolha um canal para buscar os templates",
        variant: "destructive",
      });
      return;
    }
    syncMutation.mutate(selectedChannelId);
  };

  const resetForm = () => {
    setFormData({
      name: "",
      templateCode: "",
      category: "UTILITY",
      language: "pt_BR",
      content: "",
      variableCount: 0,
    });
  };

  const openEditDialog = (template: MessageTemplate) => {
    setEditingTemplate(template);
    setFormData({
      name: template.name,
      templateCode: template.templateCode,
      category: template.category as typeof formData.category,
      language: template.language,
      content: template.content,
      variableCount: template.variableCount,
    });
  };

  const handleSubmit = () => {
    if (!formData.name.trim() || !formData.templateCode.trim() || !formData.content.trim()) {
      toast({
        title: "Campos obrigatórios",
        description: "Preencha todos os campos obrigatórios",
        variant: "destructive",
      });
      return;
    }

    if (editingTemplate) {
      updateMutation.mutate({ id: editingTemplate.id, data: formData });
    } else {
      createMutation.mutate(formData);
    }
  };

  const countVariables = (content: string): number => {
    const matches = content.match(/\{\{(\d+)\}\}/g);
    return matches ? new Set(matches).size : 0;
  };

  const handleContentChange = (content: string) => {
    setFormData(prev => ({
      ...prev,
      content,
      variableCount: countVariables(content),
    }));
  };

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-semibold">Templates de Mensagens</h1>
          <p className="text-muted-foreground">
            Gerencie seus templates de mensagens para envio rápido
          </p>
        </div>
        <div className="flex gap-2">
          <Dialog open={isSyncOpen} onOpenChange={setIsSyncOpen}>
            <DialogTrigger asChild>
              <Button variant="outline" data-testid="button-sync-templates">
                <Download className="h-4 w-4 mr-2" />
                Sincronizar da Meta
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Sincronizar Templates da Meta</DialogTitle>
                <DialogDescription>
                  Importe automaticamente seus templates aprovados do WhatsApp Business
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4 py-4">
                <div className="space-y-2">
                  <Label>Selecione o Canal</Label>
                  <Select value={selectedChannelId} onValueChange={setSelectedChannelId}>
                    <SelectTrigger data-testid="select-sync-channel">
                      <SelectValue placeholder="Escolha um canal" />
                    </SelectTrigger>
                    <SelectContent>
                      {channels.map((channel) => (
                        <SelectItem key={channel.id} value={channel.id}>
                          {channel.phoneNumber}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-muted-foreground">
                    O canal precisa ter o WABA ID configurado para sincronizar templates
                  </p>
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setIsSyncOpen(false)}>
                  Cancelar
                </Button>
                <Button 
                  onClick={handleSync}
                  disabled={syncMutation.isPending || !selectedChannelId}
                  data-testid="button-confirm-sync"
                >
                  {syncMutation.isPending ? (
                    <>
                      <RefreshCw className="h-4 w-4 mr-2 animate-spin" />
                      Sincronizando...
                    </>
                  ) : (
                    <>
                      <Download className="h-4 w-4 mr-2" />
                      Sincronizar
                    </>
                  )}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
          <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
            <DialogTrigger asChild>
              <Button data-testid="button-create-template" onClick={resetForm}>
                <Plus className="h-4 w-4 mr-2" />
                Novo Template
              </Button>
            </DialogTrigger>
          <DialogContent className="max-w-2xl">
            <DialogHeader>
              <DialogTitle>Criar Novo Template</DialogTitle>
              <DialogDescription>
                Crie um template para envio rápido de mensagens. Use {"{{1}}"}, {"{{2}}"}, etc. para variáveis.
              </DialogDescription>
            </DialogHeader>
            <TemplateForm
              formData={formData}
              setFormData={setFormData}
              onContentChange={handleContentChange}
            />
            <DialogFooter>
              <Button variant="outline" onClick={() => setIsCreateOpen(false)}>
                Cancelar
              </Button>
              <Button 
                onClick={handleSubmit} 
                disabled={createMutation.isPending}
                data-testid="button-save-template"
              >
                {createMutation.isPending ? "Salvando..." : "Criar Template"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
        </div>
      </div>

      {isLoading && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <Skeleton className="h-40" />
          <Skeleton className="h-40" />
          <Skeleton className="h-40" />
        </div>
      )}

      {!isLoading && templates.length === 0 && (
        <Card className="p-8 text-center">
          <div className="h-12 w-12 rounded-full bg-muted flex items-center justify-center mx-auto mb-4">
            <FileText className="h-6 w-6 text-muted-foreground" />
          </div>
          <h3 className="text-lg font-semibold mb-2">Nenhum template cadastrado</h3>
          <p className="text-muted-foreground mb-4">
            Crie seu primeiro template para agilizar o envio de mensagens
          </p>
          <Button onClick={() => setIsCreateOpen(true)}>
            <Plus className="h-4 w-4 mr-2" />
            Criar Primeiro Template
          </Button>
        </Card>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {templates.map((template) => (
          <Card key={template.id} data-testid={`card-template-${template.id}`}>
            <CardHeader className="pb-3">
              <div className="flex items-start justify-between gap-2">
                <div className="flex-1 min-w-0">
                  <CardTitle className="text-base truncate">{template.name}</CardTitle>
                  <CardDescription className="font-mono text-xs mt-1">
                    {template.templateCode}
                  </CardDescription>
                </div>
                <Badge variant="secondary">{template.category}</Badge>
              </div>
            </CardHeader>
            <CardContent className="pb-3">
              <p className="text-sm text-muted-foreground line-clamp-3">
                {template.content}
              </p>
              <div className="flex items-center gap-2 mt-3 text-xs text-muted-foreground">
                <Code className="h-3 w-3" />
                <span>{template.variableCount} variável(eis)</span>
                <span className="mx-1">·</span>
                <span>{template.language}</span>
              </div>
            </CardContent>
            <CardFooter className="pt-0 gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => openEditDialog(template)}
                data-testid={`button-edit-template-${template.id}`}
              >
                <Edit className="h-3 w-3 mr-1" />
                Editar
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => deleteMutation.mutate(template.id)}
                disabled={deleteMutation.isPending}
                data-testid={`button-delete-template-${template.id}`}
              >
                <Trash2 className="h-3 w-3 mr-1" />
                Excluir
              </Button>
            </CardFooter>
          </Card>
        ))}
      </div>

      <Dialog open={!!editingTemplate} onOpenChange={(open) => !open && setEditingTemplate(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Editar Template</DialogTitle>
            <DialogDescription>
              Atualize os dados do template de mensagem
            </DialogDescription>
          </DialogHeader>
          <TemplateForm
            formData={formData}
            setFormData={setFormData}
            onContentChange={handleContentChange}
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditingTemplate(null)}>
              Cancelar
            </Button>
            <Button 
              onClick={handleSubmit} 
              disabled={updateMutation.isPending}
            >
              {updateMutation.isPending ? "Salvando..." : "Salvar Alterações"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

interface TemplateFormProps {
  formData: {
    name: string;
    templateCode: string;
    category: "UTILITY" | "MARKETING" | "AUTHENTICATION";
    language: string;
    content: string;
    variableCount: number;
  };
  setFormData: (data: any) => void;
  onContentChange: (content: string) => void;
}

function TemplateForm({ formData, setFormData, onContentChange }: TemplateFormProps) {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label htmlFor="name">Nome do Template</Label>
          <Input
            id="name"
            placeholder="Ex: Lembrete de Pagamento"
            value={formData.name}
            onChange={(e) => setFormData((prev: any) => ({ ...prev, name: e.target.value }))}
            data-testid="input-template-name"
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="templateCode">Código Meta</Label>
          <Input
            id="templateCode"
            placeholder="Ex: payment_reminder_v1"
            value={formData.templateCode}
            onChange={(e) => setFormData((prev: any) => ({ ...prev, templateCode: e.target.value }))}
            className="font-mono"
            data-testid="input-template-code"
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label htmlFor="category">Categoria</Label>
          <Select
            value={formData.category}
            onValueChange={(value) => setFormData((prev: any) => ({ ...prev, category: value }))}
          >
            <SelectTrigger data-testid="select-template-category">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="UTILITY">Utilitário</SelectItem>
              <SelectItem value="MARKETING">Marketing</SelectItem>
              <SelectItem value="AUTHENTICATION">Autenticação</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="language">Idioma</Label>
          <Select
            value={formData.language}
            onValueChange={(value) => setFormData((prev: any) => ({ ...prev, language: value }))}
          >
            <SelectTrigger data-testid="select-template-language">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="pt_BR">Português (Brasil)</SelectItem>
              <SelectItem value="en_US">Inglês (EUA)</SelectItem>
              <SelectItem value="es">Espanhol</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="content">Conteúdo do Template</Label>
        <Textarea
          id="content"
          placeholder="Olá {{1}}, seu pagamento de R$ {{2}} vence em {{3}}."
          value={formData.content}
          onChange={(e) => onContentChange(e.target.value)}
          className="min-h-32 font-mono text-sm"
          data-testid="input-template-content"
        />
        <div className="flex justify-between items-center text-xs text-muted-foreground">
          <span>Use {"{{1}}"}, {"{{2}}"}, etc. para adicionar variáveis</span>
          <span>{formData.variableCount} variável(eis) detectada(s)</span>
        </div>
      </div>

      {formData.variableCount > 0 && (
        <div className="p-3 bg-muted/50 rounded-md">
          <p className="text-sm font-medium mb-2">Preview com variáveis de exemplo:</p>
          <p className="text-sm text-muted-foreground">
            {formData.content.replace(/\{\{(\d+)\}\}/g, (_, num) => `[Variável ${num}]`)}
          </p>
        </div>
      )}
    </div>
  );
}
