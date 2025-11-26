import { useQuery, useMutation } from "@tanstack/react-query";
import { useState, useEffect } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { Plus, Copy, Check } from "lucide-react";
import type { Department } from "@shared/schema";

interface DepartmentWithApiKey extends Department {
  apiKey?: string;
}

export default function AdminDepartments() {
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [newApiKey, setNewApiKey] = useState<string | null>(null);
  const [copiedApiKey, setCopiedApiKey] = useState(false);
  const [showAdminLogin, setShowAdminLogin] = useState(false);
  const { toast } = useToast();

  // Check if admin key exists
  const hasAdminKey = typeof window !== 'undefined' && localStorage.getItem('nexus_admin_key');

  // Fetch departments
  const { data: departments, isLoading, error } = useQuery<DepartmentWithApiKey[]>({
    queryKey: ["/api/v1/admin/departments"],
    enabled: !!hasAdminKey,
  });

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

  // Create department mutation
  const createMutation = useMutation({
    mutationFn: async (data: { name: string; monthlyBudgetLimit?: number }) => {
      const response = await apiRequest("/api/v1/admin/departments", {
        method: "POST",
        body: JSON.stringify(data),
        useAdminAuth: true,
      });
      return response.data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["/api/v1/admin/departments"] });
      setNewApiKey(data.apiKey || null);
      toast({
        title: "Departamento criado!",
        description: `${data.name} foi criado com sucesso. Copie a chave API antes de fechar.`,
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Erro ao criar departamento",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  // Toggle active status
  const toggleActiveMutation = useMutation({
    mutationFn: async ({ id, isActive }: { id: string; isActive: number }) => {
      await apiRequest(`/api/v1/admin/departments/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ isActive: isActive ? 0 : 1 }),
        useAdminAuth: true,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/v1/admin/departments"] });
      toast({
        title: "Status atualizado",
        description: "O status do departamento foi alterado.",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Erro ao atualizar",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const name = formData.get("name") as string;
    const budget = formData.get("budget") as string;

    createMutation.mutate({
      name,
      monthlyBudgetLimit: budget ? parseInt(budget) * 100 : undefined, // Converter para centavos
    });
  };

  const copyApiKey = () => {
    if (newApiKey) {
      navigator.clipboard.writeText(newApiKey);
      setCopiedApiKey(true);
      setTimeout(() => setCopiedApiKey(false), 2000);
    }
  };

  const formatCurrency = (cents: number | null) => {
    if (!cents) return "Sem limite";
    return new Intl.NumberFormat("pt-BR", {
      style: "currency",
      currency: "BRL",
    }).format(cents / 100);
  };

  // Show login dialog if no admin key
  if (showAdminLogin) {
    return (
      <div className="container mx-auto p-6 max-w-md">
        <Card>
          <CardHeader>
            <CardTitle>Autenticação de Administrador</CardTitle>
            <CardDescription>
              Insira a chave de admin para acessar esta área
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleAdminLogin} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="adminKey">Chave de Admin (ADMIN_API_KEY)</Label>
                <Input
                  id="adminKey"
                  name="adminKey"
                  type="password"
                  placeholder="Digite a chave de administrador"
                  required
                  data-testid="input-admin-key"
                />
              </div>
              <Button type="submit" className="w-full" data-testid="button-login-admin">
                Entrar
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="container mx-auto p-6 space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold">Departamentos</h1>
          <p className="text-muted-foreground">Gerencie os departamentos do sistema</p>
        </div>
        <Dialog open={isCreateDialogOpen} onOpenChange={setIsCreateDialogOpen}>
          <DialogTrigger asChild>
            <Button data-testid="button-create-department">
              <Plus className="w-4 h-4 mr-2" />
              Novo Departamento
            </Button>
          </DialogTrigger>
          <DialogContent data-testid="dialog-create-department">
            <DialogHeader>
              <DialogTitle>Criar Novo Departamento</DialogTitle>
              <DialogDescription>
                Preencha as informações do departamento. A chave API será gerada automaticamente.
              </DialogDescription>
            </DialogHeader>

            {newApiKey ? (
              <div className="space-y-4">
                <div className="p-4 bg-green-50 dark:bg-green-950 border border-green-200 dark:border-green-800 rounded-md">
                  <p className="text-sm font-medium text-green-800 dark:text-green-200 mb-2">
                    ✅ Departamento criado com sucesso!
                  </p>
                  <p className="text-xs text-green-700 dark:text-green-300 mb-3">
                    Copie esta chave API agora. Ela não será mostrada novamente.
                  </p>
                  <div className="flex gap-2">
                    <Input
                      readOnly
                      value={newApiKey}
                      data-testid="input-api-key"
                      className="font-mono text-xs"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      onClick={copyApiKey}
                      data-testid="button-copy-api-key"
                    >
                      {copiedApiKey ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                    </Button>
                  </div>
                </div>
                <Button
                  onClick={() => {
                    setNewApiKey(null);
                    setIsCreateDialogOpen(false);
                  }}
                  className="w-full"
                  data-testid="button-close-dialog"
                >
                  Fechar
                </Button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="name">Nome do Departamento</Label>
                  <Input
                    id="name"
                    name="name"
                    placeholder="Ex: Vendas, Suporte, Marketing"
                    required
                    data-testid="input-department-name"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="budget">Orçamento Mensal (R$)</Label>
                  <Input
                    id="budget"
                    name="budget"
                    type="number"
                    step="0.01"
                    placeholder="Ex: 500.00 (opcional)"
                    data-testid="input-department-budget"
                  />
                  <p className="text-xs text-muted-foreground">
                    Deixe vazio para sem limite de orçamento
                  </p>
                </div>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setIsCreateDialogOpen(false)}
                    className="flex-1"
                    data-testid="button-cancel-create"
                  >
                    Cancelar
                  </Button>
                  <Button
                    type="submit"
                    disabled={createMutation.isPending}
                    className="flex-1"
                    data-testid="button-submit-department"
                  >
                    {createMutation.isPending ? "Criando..." : "Criar Departamento"}
                  </Button>
                </div>
              </form>
            )}
          </DialogContent>
        </Dialog>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Lista de Departamentos</CardTitle>
          <CardDescription>Todos os departamentos cadastrados no sistema</CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="space-y-2">
              {[1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-16 w-full" />
              ))}
            </div>
          ) : departments && departments.length > 0 ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nome</TableHead>
                  <TableHead>Orçamento Mensal</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Criado em</TableHead>
                  <TableHead className="text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {departments.map((dept) => (
                  <TableRow key={dept.id} data-testid={`row-department-${dept.id}`}>
                    <TableCell className="font-medium">{dept.name}</TableCell>
                    <TableCell>{formatCurrency(dept.monthlyBudgetLimit)}</TableCell>
                    <TableCell>
                      <Badge variant={dept.isActive ? "default" : "secondary"} data-testid={`badge-status-${dept.id}`}>
                        {dept.isActive ? "Ativo" : "Inativo"}
                      </Badge>
                    </TableCell>
                    <TableCell>{new Date(dept.createdAt).toLocaleDateString("pt-BR")}</TableCell>
                    <TableCell className="text-right">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => toggleActiveMutation.mutate({ id: dept.id, isActive: dept.isActive })}
                        disabled={toggleActiveMutation.isPending}
                        data-testid={`button-toggle-${dept.id}`}
                      >
                        {dept.isActive ? "Desativar" : "Ativar"}
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <div className="text-center py-8 text-muted-foreground">
              <p>Nenhum departamento cadastrado</p>
              <p className="text-sm mt-2">Clique em "Novo Departamento" para começar</p>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
