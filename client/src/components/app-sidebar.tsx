import { useLocation, Link } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { useAuth, getAuthHeaders } from "@/lib/auth-context";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarHeader,
  SidebarFooter,
} from "@/components/ui/sidebar";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { MessageSquare, FileText, LogOut, Phone, Settings, BarChart3, Building2, Radio, Users } from "lucide-react";
import type { Channel } from "@shared/schema";

interface AppSidebarProps {
  selectedChannelId: string | null;
  onChannelChange: (channelId: string) => void;
}

export function AppSidebar({ selectedChannelId, onChannelChange }: AppSidebarProps) {
  const [location] = useLocation();
  const { apiKey, logout, isAuthenticated } = useAuth();

  const { data: channelsData, isLoading: channelsLoading } = useQuery<{ data: Channel[] }>({
    queryKey: ['/api/v1/channels'],
    enabled: isAuthenticated,
  });

  const channels = channelsData?.data || [];
  const selectedChannel = channels.find(c => c.id === selectedChannelId);

  const menuItems = [
    { title: "Mensagens", url: "/", icon: MessageSquare },
    { title: "Templates", url: "/templates", icon: FileText },
    { title: "Contatos", url: "/contacts", icon: Users },
    { title: "Analytics", url: "/analytics", icon: BarChart3 },
  ];

  const adminItems = [
    { title: "Departamentos", url: "/admin/departments", icon: Building2 },
    { title: "Canais", url: "/admin/channels", icon: Radio },
  ];

  const settingsItems = [
    { title: "Configurações", url: "/settings", icon: Settings },
  ];

  if (!isAuthenticated) {
    return null;
  }

  return (
    <Sidebar>
      <SidebarHeader className="p-4 border-b border-sidebar-border">
        <div className="flex items-center gap-2">
          <div className="h-8 w-8 rounded-md bg-sidebar-primary flex items-center justify-center">
            <MessageSquare className="h-4 w-4 text-sidebar-primary-foreground" />
          </div>
          <div>
            <h1 className="font-semibold text-sm">NexusCore</h1>
            <p className="text-xs text-muted-foreground">WhatsApp Gateway</p>
          </div>
        </div>
      </SidebarHeader>
      
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Canal de Envio</SidebarGroupLabel>
          <SidebarGroupContent className="px-2">
            <Select 
              value={selectedChannelId || ""} 
              onValueChange={onChannelChange}
              disabled={channelsLoading}
            >
              <SelectTrigger 
                className="w-full" 
                data-testid="select-channel"
              >
                <SelectValue placeholder={channelsLoading ? "Carregando..." : "Selecione um canal"}>
                  {selectedChannel && (
                    <div className="flex items-center gap-2">
                      <Phone className="h-3 w-3" />
                      <span className="font-mono text-sm">
                        {formatPhoneNumber(selectedChannel.phoneNumber)}
                      </span>
                    </div>
                  )}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {channels.map((channel) => (
                  <SelectItem 
                    key={channel.id} 
                    value={channel.id}
                    data-testid={`select-channel-option-${channel.id}`}
                  >
                    <div className="flex items-center gap-2">
                      <Phone className="h-3 w-3" />
                      <span className="font-mono">
                        {formatPhoneNumber(channel.phoneNumber)}
                      </span>
                      {channel.isActive === 1 && (
                        <Badge variant="secondary" className="text-xs">Ativo</Badge>
                      )}
                    </div>
                  </SelectItem>
                ))}
                {channels.length === 0 && !channelsLoading && (
                  <div className="p-2 text-sm text-muted-foreground text-center">
                    Nenhum canal cadastrado
                  </div>
                )}
              </SelectContent>
            </Select>
          </SidebarGroupContent>
        </SidebarGroup>

        <SidebarGroup>
          <SidebarGroupLabel>Menu</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {menuItems.map((item) => (
                <SidebarMenuItem key={item.title}>
                  <SidebarMenuButton asChild isActive={location === item.url}>
                    <Link href={item.url} data-testid={`link-${item.title.toLowerCase()}`}>
                      <item.icon className="h-4 w-4" />
                      <span>{item.title}</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        <SidebarGroup>
          <SidebarGroupLabel>Administração</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {adminItems.map((item) => (
                <SidebarMenuItem key={item.title}>
                  <SidebarMenuButton asChild isActive={location === item.url}>
                    <Link href={item.url} data-testid={`link-${item.title.toLowerCase()}`}>
                      <item.icon className="h-4 w-4" />
                      <span>{item.title}</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        <SidebarGroup>
          <SidebarGroupLabel>Sistema</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {settingsItems.map((item) => (
                <SidebarMenuItem key={item.title}>
                  <SidebarMenuButton asChild isActive={location === item.url}>
                    <Link href={item.url} data-testid={`link-${item.title.toLowerCase()}`}>
                      <item.icon className="h-4 w-4" />
                      <span>{item.title}</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="p-4 border-t border-sidebar-border">
        <Button 
          variant="ghost" 
          className="w-full justify-start gap-2"
          onClick={logout}
          data-testid="button-logout"
        >
          <LogOut className="h-4 w-4" />
          Sair
        </Button>
      </SidebarFooter>
    </Sidebar>
  );
}

function formatPhoneNumber(phone: string): string {
  const cleaned = phone.replace(/\D/g, '');
  if (cleaned.length === 13) {
    return `+${cleaned.slice(0, 2)} (${cleaned.slice(2, 4)}) ${cleaned.slice(4, 9)}-${cleaned.slice(9)}`;
  }
  if (cleaned.length === 12) {
    return `+${cleaned.slice(0, 2)} (${cleaned.slice(2, 4)}) ${cleaned.slice(4, 8)}-${cleaned.slice(8)}`;
  }
  return phone;
}
