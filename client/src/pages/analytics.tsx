import { useState, useMemo, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination";
import { LineChart, Line, PieChart, Pie, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, Cell } from "recharts";
import { TrendingUp, MessageSquare, CheckCircle2, XCircle, Clock, DollarSign, Users, Calendar, Search, Filter } from "lucide-react";
import { format, subDays, startOfDay, endOfDay } from "date-fns";
import type { centralMessages, channels } from "@shared/schema";

type Message = typeof centralMessages.$inferSelect;
type Channel = typeof channels.$inferSelect;

const STATUS_COLORS: Record<string, string> = {
  pendente: "#94a3b8",
  enviada: "#3b82f6",
  entregue: "#10b981",
  lida: "#8b5cf6",
  falhou: "#ef4444",
};

const ITEMS_PER_PAGE = 50;

export default function Analytics() {
  const [dateRange, setDateRange] = useState<string>("7");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [channelFilter, setChannelFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [currentPage, setCurrentPage] = useState<number>(1);

  const { data: messagesData, isLoading: messagesLoading } = useQuery<{ data: Message[] }>({
    queryKey: ["/api/v1/messages"],
    refetchInterval: 10000,
  });

  const { data: channelsData, isLoading: channelsLoading } = useQuery<{ data: Channel[] }>({
    queryKey: ["/api/v1/channels"],
  });

  const messages = messagesData?.data || [];
  const channels = channelsData?.data || [];

  // Memoize filtered messages for performance
  const filteredMessages = useMemo(() => {
    const startDate = subDays(new Date(), parseInt(dateRange));
    
    return messages.filter((msg) => {
      const msgDate = new Date(msg.createdAt);
      const isInDateRange = msgDate >= startDate;
      const matchesStatus = statusFilter === "all" || msg.status === statusFilter;
      const matchesChannel = channelFilter === "all" || msg.channelId === channelFilter;
      const matchesSearch =
        searchQuery === "" ||
        msg.contactPhone.toLowerCase().includes(searchQuery.toLowerCase()) ||
        msg.content?.toLowerCase().includes(searchQuery.toLowerCase());

      return isInDateRange && matchesStatus && matchesChannel && matchesSearch;
    });
  }, [messages, dateRange, statusFilter, channelFilter, searchQuery]);

  // Reset page when filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [dateRange, statusFilter, channelFilter, searchQuery]);

  // Calculate KPIs (memoized)
  const kpis = useMemo(() => {
    const totalMessages = filteredMessages.length;
    const sentMessages = filteredMessages.filter((m) => ["enviada", "entregue", "lida"].includes(m.status)).length;
    const failedMessages = filteredMessages.filter((m) => m.status === "falhou").length;
    const successRate = totalMessages > 0 ? ((sentMessages / totalMessages) * 100).toFixed(1) : "0";
    const totalCost = filteredMessages.reduce((sum, m) => sum + (m.costCents || 0), 0) / 100;

    return { totalMessages, sentMessages, failedMessages, successRate, totalCost };
  }, [filteredMessages]);

  // Prepare timeline data (memoized, optimized single pass)
  const timelineData = useMemo(() => {
    const days = parseInt(dateRange);
    const dailyStats = Array.from({ length: days }, (_, i) => {
      const date = subDays(new Date(), days - i - 1);
      return {
        date: format(date, "dd/MM"),
        dayStart: startOfDay(date),
        dayEnd: endOfDay(date),
        total: 0,
        sent: 0,
        failed: 0,
      };
    });

    // Single pass through messages
    filteredMessages.forEach((msg) => {
      const msgDate = new Date(msg.createdAt);
      const dayIndex = dailyStats.findIndex(
        (d) => msgDate >= d.dayStart && msgDate <= d.dayEnd
      );
      if (dayIndex !== -1) {
        dailyStats[dayIndex].total++;
        if (["enviada", "entregue", "lida"].includes(msg.status)) {
          dailyStats[dayIndex].sent++;
        }
        if (msg.status === "falhou") {
          dailyStats[dayIndex].failed++;
        }
      }
    });

    return dailyStats.map(({ date, total, sent, failed }) => ({ date, total, sent, failed }));
  }, [filteredMessages, dateRange]);

  // Prepare status distribution (memoized)
  const statusData = useMemo(() => {
    return [
      { name: "Enviadas", value: filteredMessages.filter((m) => m.status === "enviada").length, color: STATUS_COLORS.enviada },
      { name: "Entregues", value: filteredMessages.filter((m) => m.status === "entregue").length, color: STATUS_COLORS.entregue },
      { name: "Lidas", value: filteredMessages.filter((m) => m.status === "lida").length, color: STATUS_COLORS.lida },
      { name: "Falhadas", value: filteredMessages.filter((m) => m.status === "falhou").length, color: STATUS_COLORS.falhou },
      { name: "Pendentes", value: filteredMessages.filter((m) => m.status === "pendente").length, color: STATUS_COLORS.pendente },
    ].filter((item) => item.value > 0);
  }, [filteredMessages]);

  // Top recipients (memoized)
  const topRecipients = useMemo(() => {
    const recipientCounts = filteredMessages.reduce((acc, msg) => {
      acc[msg.contactPhone] = (acc[msg.contactPhone] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    return Object.entries(recipientCounts)
      .sort(([, a], [, b]) => b - a)
      .slice(0, 10)
      .map(([phone, count]) => ({
        phone: phone.length > 11 ? phone.slice(-11) : phone,
        count,
      }));
  }, [filteredMessages]);

  // Pagination
  const totalPages = Math.ceil(filteredMessages.length / ITEMS_PER_PAGE);
  const paginatedMessages = useMemo(() => {
    const start = (currentPage - 1) * ITEMS_PER_PAGE;
    return filteredMessages.slice(start, start + ITEMS_PER_PAGE);
  }, [filteredMessages, currentPage]);

  if (messagesLoading) {
    return (
      <div className="p-6 space-y-6">
        <Skeleton className="h-8 w-64" />
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-32" />
          ))}
        </div>
        <Skeleton className="h-96" />
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full overflow-hidden">
      <div className="flex-1 overflow-y-auto">
        <div className="p-6 space-y-6">
          {/* Header */}
          <div>
            <h1 className="text-3xl font-bold" data-testid="text-analytics-title">
              Painel de Analytics
            </h1>
            <p className="text-muted-foreground">Análise detalhada de mensagens e performance</p>
          </div>

          {/* Filters */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Filter className="h-5 w-5" />
                Filtros
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="space-y-2">
                  <label className="text-sm font-medium">Período</label>
                  <Select value={dateRange} onValueChange={setDateRange}>
                    <SelectTrigger data-testid="select-date-range">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="1">Hoje</SelectItem>
                      <SelectItem value="7">Últimos 7 dias</SelectItem>
                      <SelectItem value="14">Últimos 14 dias</SelectItem>
                      <SelectItem value="30">Últimos 30 dias</SelectItem>
                      <SelectItem value="90">Últimos 90 dias</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium">Status</label>
                  <Select value={statusFilter} onValueChange={setStatusFilter}>
                    <SelectTrigger data-testid="select-status-filter">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Todos</SelectItem>
                      <SelectItem value="enviada">Enviadas</SelectItem>
                      <SelectItem value="entregue">Entregues</SelectItem>
                      <SelectItem value="lida">Lidas</SelectItem>
                      <SelectItem value="falhou">Falhadas</SelectItem>
                      <SelectItem value="pendente">Pendentes</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium">Canal</label>
                  <Select value={channelFilter} onValueChange={setChannelFilter}>
                    <SelectTrigger data-testid="select-channel-filter" disabled={channelsLoading}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Todos os canais</SelectItem>
                      {channels.length > 0 ? (
                        channels.map((channel) => (
                          <SelectItem key={channel.id} value={channel.id}>
                            {channel.phoneNumber}
                          </SelectItem>
                        ))
                      ) : (
                        <div className="p-2 text-sm text-muted-foreground text-center">
                          Nenhum canal disponível
                        </div>
                      )}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium">Buscar</label>
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                      placeholder="Número ou texto..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="pl-9"
                      data-testid="input-search"
                    />
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* KPI Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Total Mensagens</CardTitle>
                <MessageSquare className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold" data-testid="text-total-messages">
                  {kpis.totalMessages.toLocaleString()}
                </div>
                <p className="text-xs text-muted-foreground">Últimos {dateRange} dias</p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Taxa de Sucesso</CardTitle>
                <TrendingUp className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-green-600" data-testid="text-success-rate">
                  {kpis.successRate}%
                </div>
                <p className="text-xs text-muted-foreground">
                  {kpis.sentMessages} de {kpis.totalMessages} enviadas
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Mensagens Enviadas</CardTitle>
                <CheckCircle2 className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-blue-600" data-testid="text-sent-messages">
                  {kpis.sentMessages.toLocaleString()}
                </div>
                <p className="text-xs text-muted-foreground">Entregues com sucesso</p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Mensagens Falhadas</CardTitle>
                <XCircle className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-red-600" data-testid="text-failed-messages">
                  {kpis.failedMessages.toLocaleString()}
                </div>
                <p className="text-xs text-muted-foreground">Com erros</p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Custo Total</CardTitle>
                <DollarSign className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold" data-testid="text-total-cost">
                  R$ {kpis.totalCost.toFixed(2)}
                </div>
                <p className="text-xs text-muted-foreground">BRL acumulado</p>
              </CardContent>
            </Card>
          </div>

          {/* Charts Row 1 */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Timeline Chart */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Calendar className="h-5 w-5" />
                  Mensagens ao Longo do Tempo
                </CardTitle>
                <CardDescription>Volume diário de mensagens</CardDescription>
              </CardHeader>
              <CardContent>
                {timelineData.length > 0 ? (
                  <ResponsiveContainer width="100%" height={300}>
                    <LineChart data={timelineData}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="date" />
                      <YAxis />
                      <Tooltip />
                      <Legend />
                      <Line type="monotone" dataKey="total" stroke="#8b5cf6" name="Total" strokeWidth={2} />
                      <Line type="monotone" dataKey="sent" stroke="#10b981" name="Enviadas" strokeWidth={2} />
                      <Line type="monotone" dataKey="failed" stroke="#ef4444" name="Falhadas" strokeWidth={2} />
                    </LineChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-[300px] flex items-center justify-center text-muted-foreground">
                    Nenhum dado disponível
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Status Distribution */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Clock className="h-5 w-5" />
                  Distribuição por Status
                </CardTitle>
                <CardDescription>Status das mensagens no período</CardDescription>
              </CardHeader>
              <CardContent>
                {statusData.length > 0 ? (
                  <ResponsiveContainer width="100%" height={300}>
                    <PieChart>
                      <Pie
                        data={statusData}
                        cx="50%"
                        cy="50%"
                        labelLine={false}
                        label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                        outerRadius={100}
                        fill="#8884d8"
                        dataKey="value"
                      >
                        {statusData.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip />
                    </PieChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-[300px] flex items-center justify-center text-muted-foreground">
                    Nenhum dado disponível
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Top Recipients Chart */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Users className="h-5 w-5" />
                Top 10 Destinatários
              </CardTitle>
              <CardDescription>Números que mais receberam mensagens</CardDescription>
            </CardHeader>
            <CardContent>
              {topRecipients.length > 0 ? (
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={topRecipients}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="phone" />
                    <YAxis />
                    <Tooltip />
                    <Bar dataKey="count" fill="#3b82f6" name="Mensagens" />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-[300px] flex items-center justify-center text-muted-foreground">
                  Nenhum dado disponível
                </div>
              )}
            </CardContent>
          </Card>

          {/* Messages Table */}
          <Card>
            <CardHeader>
              <CardTitle>Histórico de Mensagens</CardTitle>
              <CardDescription>
                Mostrando {paginatedMessages.length} de {filteredMessages.length} mensagens
                {filteredMessages.length !== messages.length && ` (${messages.length} total)`}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Data/Hora</TableHead>
                      <TableHead>Destinatário</TableHead>
                      <TableHead>Direção</TableHead>
                      <TableHead>Tipo</TableHead>
                      <TableHead>Categoria</TableHead>
                      <TableHead>Conteúdo</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Custo</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {paginatedMessages.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={8} className="text-center text-muted-foreground">
                          Nenhuma mensagem encontrada
                        </TableCell>
                      </TableRow>
                    ) : (
                      paginatedMessages.map((msg) => (
                        <TableRow key={msg.id} data-testid={`row-message-${msg.id}`}>
                          <TableCell className="text-sm">{format(new Date(msg.createdAt), "dd/MM/yy HH:mm")}</TableCell>
                          <TableCell className="font-mono text-sm">{msg.contactPhone}</TableCell>
                          <TableCell>
                            <Badge 
                              variant={msg.direction === "IN" ? "secondary" : "outline"} 
                              className="text-xs"
                            >
                              {msg.direction === "IN" ? "Entrada" : "Saída"}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline" className="text-xs">
                              {msg.messageType}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            {msg.templateCategory ? (
                              <Badge 
                                variant="secondary"
                                className="text-xs"
                                style={{
                                  backgroundColor: msg.templateCategory === "MARKETING" ? "#fbbf2420" : 
                                                  msg.templateCategory === "UTILITY" ? "#3b82f620" : 
                                                  "#10b98120",
                                  color: msg.templateCategory === "MARKETING" ? "#f59e0b" : 
                                        msg.templateCategory === "UTILITY" ? "#3b82f6" : 
                                        "#10b981",
                                  borderColor: msg.templateCategory === "MARKETING" ? "#f59e0b" : 
                                              msg.templateCategory === "UTILITY" ? "#3b82f6" : 
                                              "#10b981",
                                }}
                              >
                                {msg.templateCategory === "MARKETING" ? "Marketing" :
                                 msg.templateCategory === "UTILITY" ? "Utilidade" :
                                 msg.templateCategory === "AUTHENTICATION" ? "Autenticação" :
                                 msg.templateCategory}
                              </Badge>
                            ) : (
                              <span className="text-xs text-muted-foreground">-</span>
                            )}
                          </TableCell>
                          <TableCell className="max-w-xs truncate text-sm">
                            {msg.content || <span className="text-muted-foreground">Template</span>}
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant={msg.status === "falhou" ? "destructive" : "secondary"}
                              style={
                                msg.status !== "falhou"
                                  ? {
                                      backgroundColor: STATUS_COLORS[msg.status] + "20",
                                      color: STATUS_COLORS[msg.status],
                                      borderColor: STATUS_COLORS[msg.status],
                                    }
                                  : undefined
                              }
                            >
                              {msg.status}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-sm">
                            {msg.isFreeMessage === 1 ? (
                              <span className="text-green-600 font-medium">Gratuito</span>
                            ) : msg.costCents !== null && msg.costCents !== undefined ? (
                              `R$ ${(msg.costCents / 100).toFixed(4)}`
                            ) : (
                              <span className="text-muted-foreground">-</span>
                            )}
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>

              {/* Pagination */}
              {totalPages > 1 && (
                <Pagination>
                  <PaginationContent>
                    <PaginationItem>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                        disabled={currentPage === 1}
                        data-testid="button-prev-page"
                      >
                        <PaginationPrevious />
                      </Button>
                    </PaginationItem>

                    {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                      let pageNum: number;
                      if (totalPages <= 5) {
                        pageNum = i + 1;
                      } else if (currentPage <= 3) {
                        pageNum = i + 1;
                      } else if (currentPage >= totalPages - 2) {
                        pageNum = totalPages - 4 + i;
                      } else {
                        pageNum = currentPage - 2 + i;
                      }

                      return (
                        <PaginationItem key={pageNum}>
                          <PaginationLink
                            onClick={() => setCurrentPage(pageNum)}
                            isActive={currentPage === pageNum}
                            className="cursor-pointer"
                            data-testid={`button-page-${pageNum}`}
                          >
                            {pageNum}
                          </PaginationLink>
                        </PaginationItem>
                      );
                    })}

                    <PaginationItem>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                        disabled={currentPage === totalPages}
                        data-testid="button-next-page"
                      >
                        <PaginationNext />
                      </Button>
                    </PaginationItem>
                  </PaginationContent>
                </Pagination>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
