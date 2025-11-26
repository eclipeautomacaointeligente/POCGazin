import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useAuth, getAuthHeaders } from "@/lib/auth-context";
import { queryClient } from "@/lib/queryClient";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useToast } from "@/hooks/use-toast";
import { Send, MessageSquare, FileText, Clock, Check, CheckCheck, AlertCircle, Phone, Info } from "lucide-react";
import type { CentralMessage, MessageTemplate } from "@shared/schema";

interface MessagingPageProps {
  selectedChannelId: string | null;
}

export default function MessagingPage({ selectedChannelId }: MessagingPageProps) {
  const { apiKey } = useAuth();
  const { toast } = useToast();
  const [recipientPhone, setRecipientPhone] = useState("");
  const [messageContent, setMessageContent] = useState("");
  const [selectedTemplate, setSelectedTemplate] = useState<MessageTemplate | null>(null);
  const [templateVariables, setTemplateVariables] = useState<string[]>([]);

  const { data: messagesData, isLoading: messagesLoading } = useQuery<{ data: CentralMessage[] }>({
    queryKey: ['/api/v1/messages'],
    enabled: !!apiKey,
    refetchInterval: 5000,
  });

  const { data: templatesData } = useQuery<{ data: MessageTemplate[] }>({
    queryKey: ['/api/v1/templates'],
    enabled: !!apiKey,
  });

  const messages = messagesData?.data || [];
  const templates = templatesData?.data || [];

  const sendMessageMutation = useMutation({
    mutationFn: async (data: { to: string; type: string; content?: string; templateName?: string; templateVariables?: string[]; channelId?: string }) => {
      const response = await fetch('/api/v1/send', {
        method: 'POST',
        body: JSON.stringify(data),
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders(apiKey),
        },
      });
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || 'Erro ao enviar mensagem');
      }
      return response.json();
    },
    onSuccess: () => {
      toast({
        title: "Mensagem enviada",
        description: "Sua mensagem foi enviada com sucesso!",
      });
      setRecipientPhone("");
      setMessageContent("");
      setSelectedTemplate(null);
      setTemplateVariables([]);
      queryClient.invalidateQueries({ queryKey: ['/api/v1/messages'] });
    },
    onError: (error: any) => {
      toast({
        title: "Erro ao enviar",
        description: error.message || "Não foi possível enviar a mensagem",
        variant: "destructive",
      });
    },
  });

  const handleSendTextMessage = () => {
    if (!recipientPhone.trim()) {
      toast({
        title: "Campo obrigatório",
        description: "Informe o número do destinatário",
        variant: "destructive",
      });
      return;
    }
    if (!messageContent.trim()) {
      toast({
        title: "Campo obrigatório",
        description: "Digite uma mensagem",
        variant: "destructive",
      });
      return;
    }
    if (!selectedChannelId) {
      toast({
        title: "Selecione um canal",
        description: "Escolha um número de telefone para enviar",
        variant: "destructive",
      });
      return;
    }

    sendMessageMutation.mutate({
      to: recipientPhone.replace(/\D/g, ''),
      type: 'text',
      content: messageContent,
      channelId: selectedChannelId,
    });
  };

  const handleSendTemplateMessage = () => {
    if (!recipientPhone.trim()) {
      toast({
        title: "Campo obrigatório",
        description: "Informe o número do destinatário",
        variant: "destructive",
      });
      return;
    }
    if (!selectedTemplate) {
      toast({
        title: "Selecione um template",
        description: "Escolha um template para enviar",
        variant: "destructive",
      });
      return;
    }
    if (!selectedChannelId) {
      toast({
        title: "Selecione um canal",
        description: "Escolha um número de telefone para enviar",
        variant: "destructive",
      });
      return;
    }

    sendMessageMutation.mutate({
      to: recipientPhone.replace(/\D/g, ''),
      type: 'template',
      templateName: selectedTemplate.templateCode,
      templateVariables: templateVariables,
      channelId: selectedChannelId,
    });
  };

  const handleSelectTemplate = (template: MessageTemplate) => {
    setSelectedTemplate(template);
    setTemplateVariables(new Array(template.variableCount).fill(''));
  };

  const updateTemplateVariable = (index: number, value: string) => {
    const newVars = [...templateVariables];
    newVars[index] = value;
    setTemplateVariables(newVars);
  };

  const getPreviewContent = () => {
    if (!selectedTemplate) return '';
    let content = selectedTemplate.content;
    templateVariables.forEach((value, index) => {
      content = content.replace(`{{${index + 1}}}`, value || `{{${index + 1}}}`);
    });
    return content;
  };

  if (!selectedChannelId) {
    return (
      <div className="flex flex-col items-center justify-center h-full p-8">
        <div className="h-16 w-16 rounded-full bg-muted flex items-center justify-center mb-4">
          <Phone className="h-8 w-8 text-muted-foreground" />
        </div>
        <h2 className="text-xl font-semibold mb-2">Selecione um Canal</h2>
        <p className="text-muted-foreground text-center max-w-md">
          Escolha um número de telefone na barra lateral para começar a enviar mensagens.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      <div className="p-6 border-b">
        <Tabs defaultValue="text" className="w-full">
          <TabsList className="mb-4">
            <TabsTrigger value="text" data-testid="tab-text-message">
              <MessageSquare className="h-4 w-4 mr-2" />
              Mensagem de Texto
            </TabsTrigger>
            <TabsTrigger value="template" data-testid="tab-template-message">
              <FileText className="h-4 w-4 mr-2" />
              Usar Template
            </TabsTrigger>
          </TabsList>

          <TabsContent value="text" className="space-y-4">
            <div className="space-y-2">
              <label className="text-sm font-medium">Número do Destinatário</label>
              <div className="relative">
                <Phone className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="5511999999999"
                  value={recipientPhone}
                  onChange={(e) => setRecipientPhone(e.target.value)}
                  className="pl-10 font-mono"
                  data-testid="input-recipient-phone"
                />
              </div>
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Mensagem</label>
              <Textarea
                placeholder="Digite sua mensagem..."
                value={messageContent}
                onChange={(e) => setMessageContent(e.target.value)}
                className="min-h-32 resize-none"
                data-testid="input-message-content"
              />
              <div className="flex justify-between items-center">
                <span className="text-xs text-muted-foreground">
                  {messageContent.length} caracteres
                </span>
                <Button 
                  onClick={handleSendTextMessage}
                  disabled={sendMessageMutation.isPending}
                  data-testid="button-send-text"
                >
                  <Send className="h-4 w-4 mr-2" />
                  {sendMessageMutation.isPending ? "Enviando..." : "Enviar"}
                </Button>
              </div>
            </div>
          </TabsContent>

          <TabsContent value="template" className="space-y-4">
            <div className="space-y-2">
              <label className="text-sm font-medium">Número do Destinatário</label>
              <div className="relative">
                <Phone className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="5511999999999"
                  value={recipientPhone}
                  onChange={(e) => setRecipientPhone(e.target.value)}
                  className="pl-10 font-mono"
                  data-testid="input-recipient-phone-template"
                />
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">Selecione um Template</label>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {templates.map((template) => (
                  <Card
                    key={template.id}
                    className={`cursor-pointer hover-elevate transition-colors ${
                      selectedTemplate?.id === template.id ? 'ring-2 ring-primary' : ''
                    }`}
                    onClick={() => handleSelectTemplate(template)}
                    data-testid={`card-template-${template.id}`}
                  >
                    <CardHeader className="p-3 pb-2">
                      <div className="flex items-center gap-2 justify-between">
                        <CardTitle className="text-sm">{template.name}</CardTitle>
                        <Badge variant="secondary" className="text-xs">
                          {template.category}
                        </Badge>
                      </div>
                    </CardHeader>
                    <CardContent className="p-3 pt-0">
                      <p className="text-xs text-muted-foreground line-clamp-2">
                        {template.content}
                      </p>
                      {template.variableCount > 0 && (
                        <p className="text-xs text-muted-foreground mt-1">
                          {template.variableCount} variável(eis)
                        </p>
                      )}
                    </CardContent>
                  </Card>
                ))}
                {templates.length === 0 && (
                  <div className="col-span-full text-center p-8 text-muted-foreground">
                    Nenhum template cadastrado. Vá para a aba Templates para criar.
                  </div>
                )}
              </div>
            </div>

            {selectedTemplate && (
              <div className="space-y-4 p-4 bg-muted/50 rounded-lg">
                <h3 className="font-medium">Template: {selectedTemplate.name}</h3>
                
                {selectedTemplate.variableCount > 0 && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {Array.from({ length: selectedTemplate.variableCount }).map((_, i) => (
                      <div key={i} className="space-y-1">
                        <label className="text-sm text-muted-foreground">
                          Variável {i + 1}
                        </label>
                        <Input
                          placeholder={`Valor para {{${i + 1}}}`}
                          value={templateVariables[i] || ''}
                          onChange={(e) => updateTemplateVariable(i, e.target.value)}
                          data-testid={`input-template-var-${i}`}
                        />
                      </div>
                    ))}
                  </div>
                )}

                <div className="space-y-1">
                  <label className="text-sm text-muted-foreground">Preview</label>
                  <div className="p-3 bg-background rounded-md border text-sm">
                    {getPreviewContent()}
                  </div>
                </div>

                <div className="flex justify-end">
                  <Button 
                    onClick={handleSendTemplateMessage}
                    disabled={sendMessageMutation.isPending}
                    data-testid="button-send-template"
                  >
                    <Send className="h-4 w-4 mr-2" />
                    {sendMessageMutation.isPending ? "Enviando..." : "Enviar Template"}
                  </Button>
                </div>
              </div>
            )}
          </TabsContent>
        </Tabs>
      </div>

      <div className="flex-1 overflow-hidden">
        <div className="p-4 border-b">
          <h2 className="font-semibold flex items-center gap-2">
            <Clock className="h-4 w-4" />
            Histórico de Mensagens
          </h2>
        </div>
        <ScrollArea className="h-[calc(100%-56px)]">
          <div className="p-4 space-y-3">
            {messagesLoading && (
              <>
                <Skeleton className="h-20 w-full" />
                <Skeleton className="h-20 w-full" />
                <Skeleton className="h-20 w-full" />
              </>
            )}
            {!messagesLoading && messages.length === 0 && (
              <div className="text-center p-8 text-muted-foreground">
                Nenhuma mensagem ainda. Envie sua primeira mensagem!
              </div>
            )}
            {messages.map((message) => (
              <MessageCard key={message.id} message={message} />
            ))}
          </div>
        </ScrollArea>
      </div>
    </div>
  );
}

function MessageCard({ message }: { message: CentralMessage }) {
  const isOutbound = message.direction === 'OUT';
  
  const getErrorInfo = () => {
    if (message.status !== 'failed' || !message.errorCode) return null;
    
    const errorMap: Record<string, { title: string; description: string }> = {
      '131047': {
        title: 'Reengajamento Necessário',
        description: 'O usuário precisa iniciar uma conversa primeiro ou responder sua última mensagem antes de receber novas mensagens.',
      },
      '131049': {
        title: 'Limite do WhatsApp',
        description: 'O WhatsApp bloqueou esta mensagem para manter a qualidade do ecossistema. Aguarde o usuário iniciar contato.',
      },
      '132001': {
        title: 'Template Não Encontrado',
        description: 'O template especificado não existe ou não está aprovado no WhatsApp Business Manager.',
      },
    };

    const errorInfo = errorMap[message.errorCode] || {
      title: `Erro ${message.errorCode}`,
      description: message.errorMessage || 'Erro desconhecido ao enviar mensagem.',
    };

    return errorInfo;
  };

  const errorInfo = getErrorInfo();
  
  return (
    <Card 
      className={`${isOutbound ? 'ml-auto' : 'mr-auto'} max-w-2xl`}
      data-testid={`card-message-${message.id}`}
    >
      <CardContent className="p-3">
        <div className="flex items-start gap-3">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-1">
              <span className="font-mono text-sm truncate">
                {isOutbound ? `Para: ${message.contactPhone}` : `De: ${message.contactPhone}`}
              </span>
              <Badge variant={isOutbound ? "default" : "secondary"} className="text-xs">
                {isOutbound ? 'Enviada' : 'Recebida'}
              </Badge>
              {message.messageType === 'template' && (
                <Badge variant="outline" className="text-xs">
                  <FileText className="h-3 w-3 mr-1" />
                  Template
                </Badge>
              )}
            </div>
            <p className="text-sm break-words">{message.content || message.templateName || '-'}</p>
            <div className="flex items-center gap-2 mt-2 text-xs text-muted-foreground">
              <span>{formatDate(message.createdAt)}</span>
              <StatusIcon status={message.status} />
              <span className="capitalize">{message.status}</span>
              {errorInfo && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Info className="h-3.5 w-3.5 text-red-500 cursor-help" data-testid="icon-error-info" />
                  </TooltipTrigger>
                  <TooltipContent className="max-w-xs" side="top">
                    <div className="space-y-1">
                      <p className="font-semibold">{errorInfo.title}</p>
                      <p className="text-xs text-muted-foreground">{errorInfo.description}</p>
                      {message.errorCode && (
                        <p className="text-xs font-mono mt-2 opacity-70">Código: {message.errorCode}</p>
                      )}
                    </div>
                  </TooltipContent>
                </Tooltip>
              )}
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function StatusIcon({ status }: { status: string }) {
  switch (status) {
    case 'delivered':
    case 'read':
      return <CheckCheck className="h-3 w-3 text-green-500" />;
    case 'sent':
      return <Check className="h-3 w-3 text-blue-500" />;
    case 'queued':
      return <Clock className="h-3 w-3 text-yellow-500" />;
    case 'failed':
      return <AlertCircle className="h-3 w-3 text-red-500" />;
    default:
      return <Clock className="h-3 w-3" />;
  }
}

function formatDate(date: string | Date): string {
  const d = new Date(date);
  const now = new Date();
  const diff = now.getTime() - d.getTime();
  
  if (diff < 60000) return 'Agora';
  if (diff < 3600000) return `${Math.floor(diff / 60000)}min atrás`;
  if (diff < 86400000) return `${Math.floor(diff / 3600000)}h atrás`;
  
  return d.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}
