import { useState } from "react";
import { useAuth } from "@/lib/auth-context";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { MessageSquare, Key } from "lucide-react";

export default function LoginPage() {
  const [apiKeyInput, setApiKeyInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const { setApiKey } = useAuth();
  const { toast } = useToast();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!apiKeyInput.trim()) {
      toast({
        title: "Erro",
        description: "Por favor, insira sua chave de API",
        variant: "destructive",
      });
      return;
    }

    setIsLoading(true);

    try {
      const response = await fetch("/api/v1/channels", {
        headers: {
          "X-Nexus-Token": apiKeyInput.trim(),
        },
      });

      if (response.ok) {
        setApiKey(apiKeyInput.trim());
        toast({
          title: "Sucesso",
          description: "Autenticado com sucesso!",
        });
      } else if (response.status === 401) {
        toast({
          title: "Erro de autenticação",
          description: "Chave de API inválida",
          variant: "destructive",
        });
      } else {
        throw new Error("Erro ao validar chave de API");
      }
    } catch (error) {
      toast({
        title: "Erro",
        description: "Não foi possível validar a chave de API",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <div className="mx-auto h-12 w-12 rounded-lg bg-primary flex items-center justify-center mb-4">
            <MessageSquare className="h-6 w-6 text-primary-foreground" />
          </div>
          <CardTitle className="text-2xl">NexusCore Gateway</CardTitle>
          <CardDescription>
            Entre com sua chave de API para acessar o painel de mensagens
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleLogin} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="apiKey">Chave de API do Departamento</Label>
              <div className="relative">
                <Key className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  id="apiKey"
                  type="password"
                  placeholder="sk_your_department_xxxxxxxxxx"
                  value={apiKeyInput}
                  onChange={(e) => setApiKeyInput(e.target.value)}
                  className="pl-10 font-mono"
                  data-testid="input-api-key"
                  autoComplete="off"
                />
              </div>
              <p className="text-xs text-muted-foreground">
                A chave de API começa com "sk_" seguido do nome do departamento
              </p>
            </div>
            <Button 
              type="submit" 
              className="w-full" 
              disabled={isLoading}
              data-testid="button-login"
            >
              {isLoading ? "Verificando..." : "Entrar"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
