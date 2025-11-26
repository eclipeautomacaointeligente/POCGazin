import { useQuery, useMutation } from "@tanstack/react-query";
import { useState, useEffect } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { Plus, Phone, Edit } from "lucide-react";
import type { Channel, Department } from "@shared/schema";

export default function AdminChannels() {
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [editingChannel, setEditingChannel] = useState<Channel | null>(null);
  const [selectedDepartment, setSelectedDepartment] = useState<string>("");
  const [showAdminLogin, setShowAdminLogin] = useState(false);
  const { toast } = useToast();

  // Check if admin key exists
  const hasAdminKey = typeof window !== 'undefined' && localStorage.getItem('nexus_admin_key');

  // Fetch all departments
  const { data: departmentsResponse, error: departmentsError } = useQuery<{ success: boolean; data: Department[]; count: number }>({
    queryKey: ["/api/v1/admin/departments"],
    enabled: !!hasAdminKey,
    retry: false,
  });
  
  const departments = departmentsResponse?.data || [];

  // Fetch all channels
  const { data: channelsResponse, isLoading, error } = useQuery<{ success: boolean; data: (Channel & { department?: Department })[]; count: number }>({
    queryKey: ["/api/v1/admin/channels"],
    enabled: !!hasAdminKey,
    retry: false,
  });
  
  const channels = channelsResponse?.data || [];
  
  // Handle authentication errors
  useEffect(() => {
    const currentError = error || departmentsError;
    if (currentError) {
      const errorMessage = currentError.message;
      // Check if it's a 401 Unauthorized error
      if (errorMessage.includes('401')) {
        localStorage.removeItem('nexus_admin_key');
        toast({
          title: "Chave de admin inválida",
          description: "A chave de administrador expirou ou é inválida. Por favor, faça login novamente.",
          variant: "destructive",
        });
        setShowAdminLogin(true);
      } else {
        toast({
          title: "Erro ao carregar dados",
          description: errorMessage,
          variant: "destructive",
        });
      }
    }
  }, [error, departmentsError, toast]);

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

  // Create channel mutation
  const createMutation = useMutation({
    mutationFn: async (data: {
      departmentId: string;
      phoneNumber: string;
      metaPhoneId: string;
      metaWabaId: string;
      metaToken: string;
    }) => {
      await apiRequest("/api/v1/admin/channels", {
        method: "POST",
        body: JSON.stringify(data),
        useAdminAuth: true,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/v1/admin/channels"] });
      setIsCreateDialogOpen(false);
      setSelectedDepartment("");
      toast({
        title: "Canal criado!",
        description: "Novo canal WhatsApp foi adicionado com sucesso.",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Erro ao criar canal",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  // Edit channel mutation
  const editMutation = useMutation({
    mutationFn: async (data: {
      id: string;
      phoneNumber?: string;
      metaPhoneId?: string;
      metaWabaId?: string;
      metaToken?: string;
    }) => {
      await apiRequest(`/api/v1/admin/channels/${data.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          phoneNumber: data.phoneNumber,
          metaPhoneId: data.metaPhoneId,
          metaWabaId: data.metaWabaId,
          metaToken: data.metaToken,
        }),
        useAdminAuth: true,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/v1/admin/channels"] });
      setIsEditDialogOpen(false);
      setEditingChannel(null);
      toast({
        title: "Canal atualizado!",
        description: "As informações foram salvas com sucesso.",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Erro ao atualizar canal",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  // Toggle active status
  const toggleActiveMutation = useMutation({
    mutationFn: async ({ id, isActive }: { id: string; isActive: number }) => {
      await apiRequest(`/api/v1/admin/channels/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ isActive: isActive ? 0 : 1 }),
        useAdminAuth: true,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/v1/admin/channels"] });
      toast({
        title: "Status atualizado",
        description: "O status do canal foi alterado.",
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

    createMutation.mutate({
      departmentId: selectedDepartment,
      phoneNumber: formData.get("phoneNumber") as string,
      metaPhoneId: formData.get("metaPhoneId") as string,
      metaWabaId: formData.get("metaWabaId") as string,
      metaToken: formData.get("metaToken") as string,
    });
  };

  const handleEditSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!editingChannel) return;

    const formData = new FormData(e.currentTarget);

    editMutation.mutate({
      id: editingChannel.id,
      phoneNumber: formData.get("phoneNumber") as string,
      metaPhoneId: formData.get("metaPhoneId") as string,
      metaWabaId: formData.get("metaWabaId") as string,
      metaToken: formData.get("metaToken") as string,
    });
  };

  const openEditDialog = (channel: Channel) => {
    setEditingChannel(channel);
    setIsEditDialogOpen(true);
  };

  const formatPhoneNumber = (phone: string) => {
    // Formatar: 5543988725535 -> +55 (43) 98872-5535
    if (phone.length === 13) {
      return `+${phone.slice(0, 2)} (${phone.slice(2, 4)}) ${phone.slice(4, 9)}-${phone.slice(9)}`;
    }
    return phone;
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
          <h1 className="text-3xl font-bold">Canais WhatsApp</h1>
          <p className="text-muted-foreground">Gerencie os números de telefone conectados</p>
        </div>
        <Dialog open={isCreateDialogOpen} onOpenChange={setIsCreateDialogOpen}>
          <DialogTrigger asChild>
            <Button data-testid="button-create-channel">
              <Plus className="w-4 h-4 mr-2" />
              Novo Canal
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-2xl" data-testid="dialog-create-channel">
            <DialogHeader>
              <DialogTitle>Adicionar Novo Canal WhatsApp</DialogTitle>
              <DialogDescription>
                Configure um novo número WhatsApp Business conectado à Meta API
              </DialogDescription>
            </DialogHeader>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="department">Departamento</Label>
                <Select
                  value={selectedDepartment}
                  onValueChange={setSelectedDepartment}
                  required
                >
                  <SelectTrigger data-testid="select-department">
                    <SelectValue placeholder="Selecione um departamento" />
                  </SelectTrigger>
                  <SelectContent>
                    {departments?.map((dept) => (
                      <SelectItem key={dept.id} value={dept.id} data-testid={`option-department-${dept.id}`}>
                        {dept.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="phoneNumber">Número de Telefone</Label>
                <Input
                  id="phoneNumber"
                  name="phoneNumber"
                  placeholder="5543988725535 (apenas números)"
                  required
                  pattern="^\d{10,15}$"
                  data-testid="input-phone-number"
                />
                <p className="text-xs text-muted-foreground">
                  Formato: código do país + DDD + número (sem espaços ou símbolos)
                </p>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="metaPhoneId">Meta Phone Number ID</Label>
                  <Input
                    id="metaPhoneId"
                    name="metaPhoneId"
                    placeholder="Ex: 845674905299326"
                    required
                    data-testid="input-meta-phone-id"
                  />
                  <p className="text-xs text-muted-foreground">
                    Encontre no Meta Business Manager
                  </p>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="metaWabaId">WhatsApp Business Account ID</Label>
                  <Input
                    id="metaWabaId"
                    name="metaWabaId"
                    placeholder="Ex: 1835835474475144"
                    required
                    data-testid="input-meta-waba-id"
                  />
                  <p className="text-xs text-muted-foreground">
                    ID da conta WABA na Meta
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="metaToken">Access Token da Meta</Label>
                <Input
                  id="metaToken"
                  name="metaToken"
                  type="password"
                  placeholder="EAAxxxx..."
                  required
                  data-testid="input-meta-token"
                />
                <p className="text-xs text-muted-foreground">
                  Token permanente gerado no Meta Business Manager
                </p>
              </div>

              <div className="flex gap-2 pt-4">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setIsCreateDialogOpen(false);
                    setSelectedDepartment("");
                  }}
                  className="flex-1"
                  data-testid="button-cancel-create"
                >
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  disabled={createMutation.isPending || !selectedDepartment}
                  className="flex-1"
                  data-testid="button-submit-channel"
                >
                  {createMutation.isPending ? "Criando..." : "Criar Canal"}
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Lista de Canais</CardTitle>
          <CardDescription>Todos os números WhatsApp configurados no sistema</CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="space-y-2">
              {[1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-16 w-full" />
              ))}
            </div>
          ) : channels && channels.length > 0 ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Número</TableHead>
                  <TableHead>Departamento</TableHead>
                  <TableHead>Meta Phone ID</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Criado em</TableHead>
                  <TableHead className="text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {channels.map((channel) => (
                  <TableRow key={channel.id} data-testid={`row-channel-${channel.id}`}>
                    <TableCell className="font-medium">
                      <div className="flex items-center gap-2">
                        <Phone className="w-4 h-4 text-muted-foreground" />
                        {formatPhoneNumber(channel.phoneNumber)}
                      </div>
                    </TableCell>
                    <TableCell>{channel.department?.name || "N/A"}</TableCell>
                    <TableCell className="font-mono text-xs">{channel.metaPhoneId}</TableCell>
                    <TableCell>
                      <Badge variant={channel.isActive ? "default" : "secondary"} data-testid={`badge-status-${channel.id}`}>
                        {channel.isActive ? "Ativo" : "Inativo"}
                      </Badge>
                    </TableCell>
                    <TableCell>{new Date(channel.createdAt).toLocaleDateString("pt-BR")}</TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => openEditDialog(channel)}
                          data-testid={`button-edit-${channel.id}`}
                        >
                          <Edit className="w-4 h-4 mr-2" />
                          Editar
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => toggleActiveMutation.mutate({ id: channel.id, isActive: channel.isActive })}
                          disabled={toggleActiveMutation.isPending}
                          data-testid={`button-toggle-${channel.id}`}
                        >
                          {channel.isActive ? "Desativar" : "Ativar"}
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <div className="text-center py-8 text-muted-foreground">
              <p>Nenhum canal cadastrado</p>
              <p className="text-sm mt-2">Clique em "Novo Canal" para começar</p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Edit Dialog */}
      <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
        <DialogContent className="max-w-2xl" data-testid="dialog-edit-channel">
          <DialogHeader>
            <DialogTitle>Editar Canal WhatsApp</DialogTitle>
            <DialogDescription>
              Atualize as informações do canal WhatsApp Business
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleEditSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="edit-phoneNumber">Número de Telefone</Label>
              <Input
                id="edit-phoneNumber"
                name="phoneNumber"
                defaultValue={editingChannel?.phoneNumber}
                placeholder="5543988725535"
                required
                data-testid="input-edit-phone-number"
              />
              <p className="text-xs text-muted-foreground">
                Formato: código do país + DDD + número (somente números)
              </p>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="edit-metaPhoneId">Meta Phone Number ID</Label>
                <Input
                  id="edit-metaPhoneId"
                  name="metaPhoneId"
                  defaultValue={editingChannel?.metaPhoneId}
                  placeholder="123456789012345"
                  required
                  data-testid="input-edit-meta-phone-id"
                />
                <p className="text-xs text-muted-foreground">
                  ID do número na Meta Business
                </p>
              </div>

              <div className="space-y-2">
                <Label htmlFor="edit-metaWabaId">WhatsApp Business Account ID</Label>
                <Input
                  id="edit-metaWabaId"
                  name="metaWabaId"
                  defaultValue={editingChannel?.metaWabaId}
                  placeholder="123456789012345"
                  required
                  data-testid="input-edit-meta-waba-id"
                />
                <p className="text-xs text-muted-foreground">
                  ID da conta WABA na Meta
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="edit-metaToken">Access Token da Meta</Label>
              <Input
                id="edit-metaToken"
                name="metaToken"
                type="password"
                defaultValue={editingChannel?.metaToken}
                placeholder="EAAxxxx... (deixe vazio para manter o atual)"
                data-testid="input-edit-meta-token"
              />
              <p className="text-xs text-muted-foreground">
                Deixe vazio para manter o token atual
              </p>
            </div>

            <div className="flex gap-2 pt-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setIsEditDialogOpen(false);
                  setEditingChannel(null);
                }}
                className="flex-1"
                data-testid="button-cancel-edit"
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={editMutation.isPending}
                className="flex-1"
                data-testid="button-submit-edit-channel"
              >
                {editMutation.isPending ? "Salvando..." : "Salvar Alterações"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
