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
import { useToast } from "@/hooks/use-toast";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { Eye, EyeOff, Save, Send, Webhook } from "lucide-react";
import type { MaskedMetaCredentials } from "@shared/schema";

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
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Send Message Test */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Send className="h-5 w-5" />
                  Teste de Envio
                </CardTitle>
                <CardDescription>
                  Teste o envio de mensagens via API Meta
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label>Exemplo de Payload (JSON)</Label>
                  <pre className="bg-muted p-3 rounded-md text-xs overflow-x-auto">
{`{
  "to": "5511999999999",
  "type": "text",
  "text": {
    "body": "Olá! Esta é uma mensagem de teste."
  }
}`}
                  </pre>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="sendPayload">Seu Payload</Label>
                  <Textarea
                    id="sendPayload"
                    placeholder="Cole o JSON do payload aqui..."
                    rows={8}
                    value={testPayload}
                    onChange={(e) => setTestPayload(e.target.value)}
                    data-testid="textarea-send-payload"
                  />
                </div>
                <Button
                  onClick={() => {
                    try {
                      const parsed = JSON.parse(testPayload);
                      setTestResult({ type: 'success', data: parsed });
                      toast({
                        title: "Payload válido!",
                        description: "O JSON está correto. Em produção, isso enviaria a mensagem.",
                      });
                    } catch (error: any) {
                      setTestResult({ type: 'error', message: error.message });
                      toast({
                        title: "Erro no JSON",
                        description: error.message,
                        variant: "destructive",
                      });
                    }
                  }}
                  className="w-full"
                  data-testid="button-validate-send"
                >
                  <Send className="h-4 w-4 mr-2" />
                  Validar Payload
                </Button>
              </CardContent>
            </Card>

            {/* Webhook Test */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Webhook className="h-5 w-5" />
                  Teste de Webhook
                </CardTitle>
                <CardDescription>
                  Simule recebimento de webhooks do Meta
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label>Exemplo de Webhook (JSON)</Label>
                  <pre className="bg-muted p-3 rounded-md text-xs overflow-x-auto">
{`{
  "object": "whatsapp_business_account",
  "entry": [{
    "changes": [{
      "value": {
        "messages": [{
          "from": "5511999999999",
          "text": {
            "body": "Oi!"
          },
          "timestamp": "1234567890"
        }]
      }
    }]
  }]
}`}
                  </pre>
                </div>
                <div className="bg-muted p-4 rounded-md">
                  <p className="text-sm font-medium mb-2">Informações de Configuração</p>
                  <div className="space-y-1 text-xs">
                    <p><span className="font-medium">Callback URL:</span></p>
                    <code className="bg-background px-2 py-1 rounded block">
                      {credentials?.webhookCallbackUrl || 'Não configurado'}
                    </code>
                    <p className="mt-2"><span className="font-medium">Verify Token:</span></p>
                    <code className="bg-background px-2 py-1 rounded block">
                      {credentials?.webhookVerifyTokenMasked || 'Não configurado'}
                    </code>
                  </div>
                </div>
                <div className="text-xs text-muted-foreground space-y-1">
                  <p>• Configure estes valores no Meta Developer Console</p>
                  <p>• Webhooks recebidos serão processados automaticamente</p>
                  <p>• Mensagens recebidas aparecem no painel de Mensagens</p>
                </div>
              </CardContent>
            </Card>
          </div>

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
