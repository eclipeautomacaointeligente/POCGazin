import { useQuery, useMutation } from "@tanstack/react-query";
import { useState, useEffect } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { Eye, EyeOff, Save, Send, Webhook, Copy } from "lucide-react";
import type { MaskedMetaCredentials, Channel } from "@shared/schema";

// Send Message Test Component
function SendMessageTest({ toast, setTestResult }: { toast: any; setTestResult: (result: any) => void }) {
  const [selectedChannel, setSelectedChannel] = useState("");
  const [messageType, setMessageType] = useState("text");
  const [to, setTo] = useState("");
  const [content, setContent] = useState("");
  const [templateName, setTemplateName] = useState("");
  const [templateVars, setTemplateVars] = useState("");

  // Fetch channels
  const { data: channelsResponse } = useQuery<{ success: boolean; data: Channel[] }>({
    queryKey: ["/api/v1/admin/channels"],
  });

  const channels = channelsResponse?.data || [];

  // Send message mutation
  const sendMutation = useMutation({
    mutationFn: async (payload: any) => {
      const response = await apiRequest("/api/v1/admin/test-send-message", {
        method: "POST",
        body: JSON.stringify(payload),
        useAdminAuth: true,
      });
      return response;
    },
    onSuccess: (data) => {
      setTestResult({ type: 'success', data });
      toast({
        title: "Mensagem enviada!",
        description: `WAMID: ${data.data.wamid}`,
      });
    },
    onError: (error: Error) => {
      setTestResult({ type: 'error', message: error.message });
      toast({
        title: "Erro ao enviar mensagem",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const handleSend = () => {
    if (!selectedChannel || !to) {
      toast({
        title: "Campos obrigatórios",
        description: "Selecione um canal e informe o número de destino",
        variant: "destructive",
      });
      return;
    }

    const payload: any = {
      channelId: selectedChannel,
      to,
      type: messageType,
    };

    if (messageType === "text") {
      payload.content = content;
    } else if (messageType === "template") {
      payload.templateName = templateName;
      payload.templateLanguage = "pt_BR";
      if (templateVars) {
        payload.templateVariables = templateVars.split(",").map(v => v.trim());
      }
    }

    sendMutation.mutate(payload);
  };

  const examplePayloads = {
    text: {
      to: "5511999999999",
      type: "text",
      content: "Olá! Esta é uma mensagem de teste.",
    },
    template: {
      to: "5511999999999",
      type: "template",
      templateName: "hello_world",
      templateLanguage: "pt_BR",
      templateVariables: [],
    },
  };

  const useExample = (type: "text" | "template") => {
    const example = examplePayloads[type];
    setMessageType(type);
    setTo(example.to);
    if (type === "text" && 'content' in example) {
      setContent(example.content);
    } else if (type === "template" && 'templateName' in example) {
      setTemplateName(example.templateName);
      setTemplateVars("");
    }
    toast({
      title: "Exemplo carregado",
      description: `Preencha o canal e clique em "Enviar Mensagem" para testar`,
    });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Send className="h-5 w-5" />
          Teste de Envio
        </CardTitle>
        <CardDescription>
          Envie mensagens reais via API Meta para testar a integração
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Examples */}
        <div className="flex gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => useExample("text")}
            data-testid="button-use-text-example"
          >
            <Copy className="h-3 w-3 mr-1" />
            Exemplo: Texto
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => useExample("template")}
            data-testid="button-use-template-example"
          >
            <Copy className="h-3 w-3 mr-1" />
            Exemplo: Template
          </Button>
        </div>

        {/* Form */}
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="channel">Canal (Channel)</Label>
              <Select value={selectedChannel} onValueChange={setSelectedChannel}>
                <SelectTrigger data-testid="select-test-channel">
                  <SelectValue placeholder="Selecione um canal" />
                </SelectTrigger>
                <SelectContent>
                  {channels.map((ch) => (
                    <SelectItem key={ch.id} value={ch.id}>
                      {ch.phoneNumber}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="messageType">Tipo de Mensagem</Label>
              <Select value={messageType} onValueChange={setMessageType}>
                <SelectTrigger data-testid="select-message-type">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="text">Texto</SelectItem>
                  <SelectItem value="template">Template</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="to">Número de Destino</Label>
            <Input
              id="to"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              placeholder="5511999999999"
              data-testid="input-test-to"
            />
            <p className="text-xs text-muted-foreground">
              Formato: código do país + DDD + número (sem símbolos)
            </p>
          </div>

          {messageType === "text" && (
            <div className="space-y-2">
              <Label htmlFor="content">Conteúdo da Mensagem</Label>
              <Textarea
                id="content"
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="Digite a mensagem..."
                rows={4}
                data-testid="textarea-test-content"
              />
            </div>
          )}

          {messageType === "template" && (
            <>
              <div className="space-y-2">
                <Label htmlFor="templateName">Nome do Template</Label>
                <Input
                  id="templateName"
                  value={templateName}
                  onChange={(e) => setTemplateName(e.target.value)}
                  placeholder="hello_world"
                  data-testid="input-test-template-name"
                />
                <p className="text-xs text-muted-foreground">
                  Nome exato do template aprovado no Meta Business Manager
                </p>
              </div>

              <div className="space-y-2">
                <Label htmlFor="templateVars">Variáveis (separadas por vírgula)</Label>
                <Input
                  id="templateVars"
                  value={templateVars}
                  onChange={(e) => setTemplateVars(e.target.value)}
                  placeholder="João, 10:00"
                  data-testid="input-test-template-vars"
                />
                <p className="text-xs text-muted-foreground">
                  Valores para substituir {'{{1}}'}, {'{{2}}'}, etc.
                </p>
              </div>
            </>
          )}

          <Button
            onClick={handleSend}
            disabled={sendMutation.isPending}
            className="w-full"
            data-testid="button-send-test-message"
          >
            <Send className="h-4 w-4 mr-2" />
            {sendMutation.isPending ? "Enviando..." : "Enviar Mensagem"}
          </Button>
        </div>

        {/* Payload Preview */}
        <div className="bg-muted p-3 rounded-md">
          <p className="text-xs font-medium mb-2">Payload JSON (preview):</p>
          <pre className="text-xs overflow-x-auto">
            {JSON.stringify({
              channelId: selectedChannel || "<selecione>",
              to: to || "5511999999999",
              type: messageType,
              ...(messageType === "text" && { content }),
              ...(messageType === "template" && {
                templateName,
                templateLanguage: "pt_BR",
                templateVariables: templateVars ? templateVars.split(",").map(v => v.trim()) : [],
              }),
            }, null, 2)}
          </pre>
        </div>
      </CardContent>
    </Card>
  );
}

// Webhook Test Component
function WebhookTest({ toast, setTestResult, credentials }: { 
  toast: any; 
  setTestResult: (result: any) => void;
  credentials: MaskedMetaCredentials | null | undefined;
}) {
  const [webhookPayload, setWebhookPayload] = useState("");

  // Test webhook mutation
  const testWebhookMutation = useMutation({
    mutationFn: async (payload: any) => {
      const response = await apiRequest("/api/v1/admin/test-webhook", {
        method: "POST",
        body: JSON.stringify(payload),
        useAdminAuth: true,
      });
      return response;
    },
    onSuccess: (data) => {
      setTestResult({ type: 'success', data });
      toast({
        title: "Webhook processado!",
        description: `Evento: ${data.data.eventType}, Message ID: ${data.data.messageId}`,
      });
    },
    onError: (error: Error) => {
      setTestResult({ type: 'error', message: error.message });
      toast({
        title: "Erro ao processar webhook",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const exampleWebhooks = {
    messageReceived: {
      object: "whatsapp_business_account",
      entry: [{
        changes: [{
          value: {
            messaging_product: "whatsapp",
            metadata: { phone_number_id: "123456789012345" },
            contacts: [{
              profile: { name: "João Silva" },
              wa_id: "5511999999999",
            }],
            messages: [{
              from: "5511999999999",
              id: "wamid.HBgNNTUxMTk5OTk5OTk5ORUCABIYIDNBMkVGRjRBMUM3QzhBMjA5MkY0MzBEQzMyMzI5NEE2AA==",
              timestamp: "1234567890",
              type: "text",
              text: {
                body: "Olá! Como posso ajudar?",
              },
            }],
          },
        }],
      }],
    },
    statusUpdate: {
      object: "whatsapp_business_account",
      entry: [{
        changes: [{
          value: {
            messaging_product: "whatsapp",
            metadata: { phone_number_id: "123456789012345" },
            statuses: [{
              id: "wamid.HBgNNTUxMTk5OTk5OTk5ORUCABIYIDNBMkVGRjRBMUM3QzhBMjA5MkY0MzBEQzMyMzI5NEE2AA==",
              status: "delivered",
              timestamp: "1234567890",
              recipient_id: "5511999999999",
            }],
          },
        }],
      }],
    },
  };

  const useExampleWebhook = (type: "messageReceived" | "statusUpdate") => {
    const example = exampleWebhooks[type];
    setWebhookPayload(JSON.stringify(example, null, 2));
    toast({
      title: "Exemplo carregado",
      description: `Webhook de ${type === "messageReceived" ? "Mensagem Recebida" : "Atualização de Status"}`,
    });
  };

  const handleTestWebhook = () => {
    try {
      const parsed = JSON.parse(webhookPayload);
      testWebhookMutation.mutate(parsed);
    } catch (error: any) {
      toast({
        title: "JSON inválido",
        description: error.message,
        variant: "destructive",
      });
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Webhook className="h-5 w-5" />
          Teste de Webhook
        </CardTitle>
        <CardDescription>
          Simule o recebimento de webhooks do Meta para validar o processamento
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Examples */}
        <div className="flex gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => useExampleWebhook("messageReceived")}
            data-testid="button-use-webhook-message"
          >
            <Copy className="h-3 w-3 mr-1" />
            Exemplo: Mensagem Recebida
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => useExampleWebhook("statusUpdate")}
            data-testid="button-use-webhook-status"
          >
            <Copy className="h-3 w-3 mr-1" />
            Exemplo: Status Update
          </Button>
        </div>

        {/* Webhook Payload */}
        <div className="space-y-2">
          <Label htmlFor="webhookPayload">Payload do Webhook (JSON)</Label>
          <Textarea
            id="webhookPayload"
            value={webhookPayload}
            onChange={(e) => setWebhookPayload(e.target.value)}
            placeholder="Cole o JSON do webhook aqui..."
            rows={12}
            className="font-mono text-xs"
            data-testid="textarea-webhook-payload"
          />
        </div>

        <Button
          onClick={handleTestWebhook}
          disabled={testWebhookMutation.isPending}
          className="w-full"
          data-testid="button-process-webhook"
        >
          <Webhook className="h-4 w-4 mr-2" />
          {testWebhookMutation.isPending ? "Processando..." : "Processar Webhook"}
        </Button>

        {/* Config Info */}
        <div className="bg-muted p-4 rounded-md">
          <p className="text-sm font-medium mb-2">Informações de Configuração</p>
          <div className="space-y-1 text-xs">
            <p><span className="font-medium">Callback URL:</span></p>
            <code className="bg-background px-2 py-1 rounded block break-all">
              {credentials?.webhookCallbackUrl || 'Não configurado'}
            </code>
            <p className="mt-2"><span className="font-medium">Verify Token:</span></p>
            <code className="bg-background px-2 py-1 rounded block">
              {credentials?.webhookVerifyTokenMasked || 'Não configurado'}
            </code>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

export default function AdminSettings() {
  const [showAdminLogin, setShowAdminLogin] = useState(false);
  const [showAppSecret, setShowAppSecret] = useState(false);
  const [showWebhookToken, setShowWebhookToken] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [testPayload, setTestPayload] = useState("");
  const [testResult, setTestResult] = useState<any>(null);
  const { toast } = useToast();

  // Check if admin key exists
  const hasAdminKey = typeof window !== 'undefined' && localStorage.getItem('nexus_admin_key');

  // Fetch Meta credentials
  const { data: credentialsResponse, isLoading } = useQuery<{ success: boolean; data: MaskedMetaCredentials | null }>({
    queryKey: ["/api/v1/admin/meta-credentials"],
    enabled: !!hasAdminKey,
    retry: false,
  });

  const credentials = credentialsResponse?.data;

  // Show login dialog if no admin key
  useEffect(() => {
    if (!hasAdminKey) {
      setShowAdminLogin(true);
    }
  }, [hasAdminKey]);

  const handleAdminLogin = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const adminKey = formData.get("adminKey") as string;
    
    if (adminKey) {
      localStorage.setItem('nexus_admin_key', adminKey);
      setShowAdminLogin(false);
      window.location.reload();
    }
  };

  // Update credentials mutation
  const updateMutation = useMutation({
    mutationFn: async (data: {
      wabaId: string;
      appId: string;
      appSecret: string;
      webhookCallbackUrl: string;
      webhookVerifyToken: string;
      apiVersion?: string;
    }) => {
      const response = await apiRequest("/api/v1/admin/meta-credentials", {
        method: "PUT",
        body: JSON.stringify(data),
        useAdminAuth: true,
      });
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/v1/admin/meta-credentials"] });
      setEditMode(false);
      setShowAppSecret(false);
      setShowWebhookToken(false);
      toast({
        title: "Credenciais atualizadas!",
        description: "As credenciais Meta foram salvas e criptografadas com sucesso.",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Erro ao salvar credenciais",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    
    updateMutation.mutate({
      wabaId: formData.get("wabaId") as string,
      appId: formData.get("appId") as string,
      appSecret: formData.get("appSecret") as string,
      webhookCallbackUrl: formData.get("webhookCallbackUrl") as string,
      webhookVerifyToken: formData.get("webhookVerifyToken") as string,
      apiVersion: formData.get("apiVersion") as string || "v21.0",
    });
  };

  // Admin login dialog
  if (showAdminLogin) {
    return (
      <div className="flex items-center justify-center min-h-[calc(100vh-4rem)]">
        <Card className="w-full max-w-md">
          <CardHeader>
            <CardTitle>Login de Administrador</CardTitle>
            <CardDescription>
              Insira sua chave de administrador para acessar as configurações
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleAdminLogin} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="adminKey">Chave de Admin</Label>
                <Input
                  id="adminKey"
                  name="adminKey"
                  type="password"
                  placeholder="Digite a chave de administrador"
                  required
                  data-testid="input-admin-key"
                />
              </div>
              <Button type="submit" className="w-full" data-testid="button-admin-login">
                Entrar
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Configurações do Sistema</h1>
        <p className="text-muted-foreground">
          Gerencie credenciais Meta e teste integrações
        </p>
      </div>

      <Tabs defaultValue="credentials" className="space-y-6">
        <TabsList>
          <TabsTrigger value="credentials" data-testid="tab-credentials">
            Credenciais Meta
          </TabsTrigger>
          <TabsTrigger value="testing" data-testid="tab-testing">
            Testes de Payload
          </TabsTrigger>
        </TabsList>

        {/* Credentials Tab */}
        <TabsContent value="credentials" className="space-y-6">
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle>Credenciais Meta Business API</CardTitle>
                  <CardDescription>
                    Configurações globais para integração com WhatsApp Business
                  </CardDescription>
                </div>
                {!editMode && credentials && (
                  <Button
                    onClick={() => setEditMode(true)}
                    variant="outline"
                    data-testid="button-edit-credentials"
                  >
                    Editar
                  </Button>
                )}
              </div>
            </CardHeader>
            <CardContent>
              {isLoading ? (
                <div className="space-y-4">
                  <Skeleton className="h-10 w-full" />
                  <Skeleton className="h-10 w-full" />
                  <Skeleton className="h-10 w-full" />
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="wabaId">WABA ID</Label>
                      <Input
                        id="wabaId"
                        name="wabaId"
                        placeholder="123456789012345"
                        defaultValue={credentials?.wabaId || ""}
                        disabled={!editMode}
                        required={editMode}
                        data-testid="input-waba-id"
                      />
                      <p className="text-xs text-muted-foreground">
                        WhatsApp Business Account ID
                      </p>
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="appId">App ID</Label>
                      <Input
                        id="appId"
                        name="appId"
                        placeholder="1234567890123456"
                        defaultValue={credentials?.appId || ""}
                        disabled={!editMode}
                        required={editMode}
                        data-testid="input-app-id"
                      />
                      <p className="text-xs text-muted-foreground">
                        Meta App ID (Facebook Developer Console)
                      </p>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="appSecret">App Secret</Label>
                    <div className="flex gap-2">
                      <Input
                        id="appSecret"
                        name="appSecret"
                        type={showAppSecret ? "text" : "password"}
                        placeholder={editMode ? "Digite o App Secret" : credentials?.appSecretMasked || "Não configurado"}
                        defaultValue=""
                        disabled={!editMode}
                        required={editMode && !credentials}
                        data-testid="input-app-secret"
                        className="flex-1"
                      />
                      {editMode && (
                        <Button
                          type="button"
                          variant="outline"
                          size="icon"
                          onClick={() => setShowAppSecret(!showAppSecret)}
                          data-testid="button-toggle-app-secret"
                        >
                          {showAppSecret ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </Button>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      App Secret do Facebook Developer (criptografado no banco)
                    </p>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="webhookCallbackUrl">Webhook Callback URL</Label>
                    <Input
                      id="webhookCallbackUrl"
                      name="webhookCallbackUrl"
                      type="url"
                      placeholder="https://seu-dominio.replit.app/api/v1/webhooks/meta"
                      defaultValue={credentials?.webhookCallbackUrl || ""}
                      disabled={!editMode}
                      required={editMode}
                      data-testid="input-webhook-url"
                    />
                    <p className="text-xs text-muted-foreground">
                      URL pública para receber webhooks do Meta
                    </p>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="webhookVerifyToken">Webhook Verify Token</Label>
                    <div className="flex gap-2">
                      <Input
                        id="webhookVerifyToken"
                        name="webhookVerifyToken"
                        type={showWebhookToken ? "text" : "password"}
                        placeholder={editMode ? "Digite o Verify Token" : credentials?.webhookVerifyTokenMasked || "Não configurado"}
                        defaultValue=""
                        disabled={!editMode}
                        required={editMode && !credentials}
                        data-testid="input-webhook-token"
                        className="flex-1"
                      />
                      {editMode && (
                        <Button
                          type="button"
                          variant="outline"
                          size="icon"
                          onClick={() => setShowWebhookToken(!showWebhookToken)}
                          data-testid="button-toggle-webhook-token"
                        >
                          {showWebhookToken ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </Button>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Token para verificação de webhook (criptografado no banco)
                    </p>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="apiVersion">Versão da API</Label>
                    <Input
                      id="apiVersion"
                      name="apiVersion"
                      placeholder="v21.0"
                      defaultValue={credentials?.apiVersion || "v21.0"}
                      disabled={!editMode}
                      data-testid="input-api-version"
                    />
                    <p className="text-xs text-muted-foreground">
                      Versão da Graph API (padrão: v21.0)
                    </p>
                  </div>

                  {editMode && (
                    <div className="flex gap-2">
                      <Button
                        type="submit"
                        disabled={updateMutation.isPending}
                        data-testid="button-save-credentials"
                      >
                        <Save className="h-4 w-4 mr-2" />
                        {updateMutation.isPending ? "Salvando..." : "Salvar Credenciais"}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => {
                          setEditMode(false);
                          setShowAppSecret(false);
                          setShowWebhookToken(false);
                        }}
                        data-testid="button-cancel-edit"
                      >
                        Cancelar
                      </Button>
                    </div>
                  )}

                  {credentials && !editMode && (
                    <div className="text-sm text-muted-foreground">
                      Última atualização: {new Date(credentials.updatedAt).toLocaleString('pt-BR')}
                    </div>
                  )}
                </form>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Testing Tab */}
        <TabsContent value="testing" className="space-y-6">
          <SendMessageTest toast={toast} setTestResult={setTestResult} />
          <WebhookTest toast={toast} setTestResult={setTestResult} credentials={credentials} />

          {/* Test Result */}
          {testResult && (
            <Card>
              <CardHeader>
                <CardTitle>Resultado do Teste</CardTitle>
              </CardHeader>
              <CardContent>
                <pre className={`p-4 rounded-md text-xs overflow-x-auto ${
                  testResult.type === 'error' ? 'bg-destructive/10 text-destructive' : 'bg-muted'
                }`}>
                  {JSON.stringify(testResult, null, 2)}
                </pre>
              </CardContent>
            </Card>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
