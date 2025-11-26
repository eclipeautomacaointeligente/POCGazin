# Manual Completo do NexusCore Enterprise Gateway

## Sumário

1. [Visão Geral](#visão-geral)
2. [Pré-requisitos](#pré-requisitos)
3. [Configuração da API Oficial do WhatsApp (Meta)](#configuração-da-api-oficial-do-whatsapp-meta)
4. [Configuração Inicial do Sistema](#configuração-inicial-do-sistema)
5. [Criando Departamentos e Obtendo Chaves de API](#criando-departamentos-e-obtendo-chaves-de-api)
6. [Registrando Canais (Números de Telefone)](#registrando-canais-números-de-telefone)
7. [Enviando Mensagens](#enviando-mensagens)
8. [Recebendo Mensagens (Webhooks)](#recebendo-mensagens-webhooks)
9. [Usando o Dashboard Frontend](#usando-o-dashboard-frontend)
10. [Integrando com Sistemas Terceiros](#integrando-com-sistemas-terceiros)
11. [Controle de Orçamento](#controle-de-orçamento)
12. [Referência Completa da API](#referência-completa-da-api)

---

## Visão Geral

O **NexusCore Enterprise Gateway** é uma plataforma multi-tenant para gerenciamento de mensagens WhatsApp Business. Cada departamento da sua empresa pode ter:

- Chave de API própria e isolada
- Múltiplos números de telefone (canais)
- Controle de orçamento mensal
- Histórico completo de mensagens
- Templates de mensagens reutilizáveis

### Arquitetura de Autenticação

```
┌─────────────────────────────────────────────────────────────┐
│                      ADMINISTRADOR                           │
│  Header: X-Nexus-Admin-Token: <ADMIN_API_KEY>               │
│  Funções: Criar/gerenciar departamentos                      │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│                      DEPARTAMENTOS                           │
│  Header: X-Nexus-Token: sk_vendas_abc123...                 │
│  Funções: Gerenciar canais, enviar mensagens, ver histórico │
└─────────────────────────────────────────────────────────────┘
```

---

## Pré-requisitos

Antes de começar, você precisa:

1. **Conta Meta Business** (https://business.facebook.com)
2. **App WhatsApp Business** criado no Meta for Developers
3. **Número de telefone** verificado e registrado na API do WhatsApp
4. **Access Token** permanente da API do WhatsApp
5. **NexusCore** rodando (local ou em produção)

---

## Configuração da API Oficial do WhatsApp (Meta)

### Passo 1: Criar Conta Meta Business

1. Acesse https://business.facebook.com
2. Clique em "Criar conta"
3. Preencha os dados da sua empresa
4. Verifique seu email e telefone

### Passo 2: Criar App no Meta for Developers

1. Acesse https://developers.facebook.com
2. Clique em "Meus Apps" > "Criar App"
3. Escolha "Empresa" como tipo
4. Selecione "WhatsApp" como produto
5. Dê um nome ao app (ex: "NexusCore Gateway")

### Passo 3: Configurar WhatsApp Business API

1. No painel do app, vá em "WhatsApp" > "Configuração da API"
2. Você verá:
   - **Phone Number ID**: Identificador do seu número (ex: `123456789012345`)
   - **WhatsApp Business Account ID**: ID da conta business (ex: `987654321098765`)
   - **Access Token**: Token de acesso temporário

### Passo 4: Gerar Token Permanente

O token temporário expira! Para obter um permanente:

1. Vá em "Configurações do Sistema" no Meta Business Manager
2. Clique em "Usuários do Sistema" > "Adicionar"
3. Crie um usuário do sistema com papel "Administrador"
4. Gere um token com as permissões:
   - `whatsapp_business_management`
   - `whatsapp_business_messaging`
5. **Guarde este token com segurança!**

### Passo 5: Verificar Número de Telefone

1. No painel WhatsApp, vá em "Números de Telefone"
2. Adicione um número de telefone
3. Complete a verificação via SMS ou chamada
4. O número ficará disponível para envio de mensagens

### Passo 6: Configurar Webhook (para receber mensagens)

1. No painel do app, vá em "WhatsApp" > "Configuração"
2. Em "Webhook", clique em "Editar"
3. Configure:
   - **URL de Callback**: `https://seu-dominio.com/api/v1/webhooks/meta`
   - **Token de Verificação**: Uma string secreta que você define
4. Inscreva-se nos campos:
   - `messages`
   - `message_status`

---

## Configuração Inicial do Sistema

### Variáveis de Ambiente Obrigatórias

```bash
# Chave de administrador (mínimo 32 caracteres)
# IMPORTANTE: Crie uma chave segura e guarde em local seguro!
ADMIN_API_KEY=sua_chave_admin_super_secreta_com_pelo_menos_32_caracteres

# Banco de dados (já configurado automaticamente no Replit)
DATABASE_URL=postgresql://...
```

### Variáveis de Ambiente Opcionais

```bash
# Para filas de mensagens assíncronas (recomendado para produção)
REDIS_URL=redis://localhost:6379

# Versão da API do WhatsApp
META_API_VERSION=v21.0
```

### Iniciando o Sistema

```bash
# Instalar dependências
npm install

# Sincronizar banco de dados
npm run db:push

# Iniciar servidor
npm run dev
```

O sistema estará disponível em `http://localhost:5000`

---

## Criando Departamentos e Obtendo Chaves de API

### Como Funciona

1. O **administrador** cria um departamento
2. O sistema gera uma **chave de API única**
3. A chave é exibida **apenas uma vez** (guarde com segurança!)
4. O departamento usa essa chave para todas as operações

### Criando um Departamento

**Requisição:**
```bash
curl -X POST http://localhost:5000/api/v1/admin/departments \
  -H "X-Nexus-Admin-Token: sua_chave_admin_aqui" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Vendas",
    "monthlyBudgetLimit": 50000
  }'
```

**Campos disponíveis:**
- `name` (obrigatório): Nome do departamento (2-100 caracteres)
- `monthlyBudgetLimit` (opcional): Limite mensal em centavos (ex: 50000 = R$ 500,00)
- `isActive` (opcional): 1 para ativo, 0 para inativo

**Resposta:**
```json
{
  "success": true,
  "data": {
    "id": "uuid-do-departamento",
    "name": "Vendas",
    "monthlyBudgetLimit": 50000,
    "isActive": 1,
    "apiKey": "sk_vendas_aBcDeFgHiJkLmNoPqRsTuVwXyZ123456"
  },
  "message": "Department created successfully. Store the API key securely - it will not be shown again!"
}
```

> **IMPORTANTE**: A chave `apiKey` é exibida APENAS nesta resposta. Copie e guarde em local seguro!

### Listando Departamentos

```bash
curl http://localhost:5000/api/v1/admin/departments \
  -H "X-Nexus-Admin-Token: sua_chave_admin_aqui"
```

### Atualizando um Departamento

```bash
curl -X PATCH http://localhost:5000/api/v1/admin/departments/uuid-do-departamento \
  -H "X-Nexus-Admin-Token: sua_chave_admin_aqui" \
  -H "Content-Type: application/json" \
  -d '{
    "monthlyBudgetLimit": 100000
  }'
```

---

## Registrando Canais (Números de Telefone)

Cada departamento pode ter múltiplos canais (números de telefone).

### Criando um Canal

**Requisição:**
```bash
curl -X POST http://localhost:5000/api/v1/channels \
  -H "X-Nexus-Token: sk_vendas_aBcDeFgHiJkLmNoPqRsTuVwXyZ123456" \
  -H "Content-Type: application/json" \
  -d '{
    "phoneNumber": "5511999998888",
    "metaPhoneId": "123456789012345",
    "metaToken": "EAAG...seu_token_permanente_aqui"
  }'
```

**Onde encontrar esses valores:**
- `phoneNumber`: Seu número SEM o sinal de + (apenas dígitos, 10-15 caracteres)
- `metaPhoneId`: Phone Number ID no painel Meta > WhatsApp > Configuração da API
- `metaToken`: Token permanente gerado no Passo 4 (System User Token)

**Resposta:**
```json
{
  "success": true,
  "data": {
    "id": "uuid-do-canal",
    "departmentId": "uuid-do-departamento",
    "phoneNumber": "5511999998888",
    "isActive": 1
  }
}
```

### Listando Canais

```bash
curl http://localhost:5000/api/v1/channels \
  -H "X-Nexus-Token: sk_vendas_..."
```

---

## Enviando Mensagens

### Mensagem de Texto Simples

```bash
curl -X POST http://localhost:5000/api/v1/send \
  -H "X-Nexus-Token: sk_vendas_..." \
  -H "Content-Type: application/json" \
  -d '{
    "channelId": "uuid-do-canal",
    "to": "5511988887777",
    "type": "text",
    "content": "Olá! Esta é uma mensagem do NexusCore."
  }'
```

> **Nota**: O campo `to` deve conter apenas dígitos (10-15 caracteres), sem o sinal +.

### Mensagem com Template (HSM)

Templates são obrigatórios para iniciar conversas com clientes que não enviaram mensagens nas últimas 24h.

```bash
curl -X POST http://localhost:5000/api/v1/send \
  -H "X-Nexus-Token: sk_vendas_..." \
  -H "Content-Type: application/json" \
  -d '{
    "channelId": "uuid-do-canal",
    "to": "5511988887777",
    "type": "template",
    "templateName": "boas_vindas",
    "templateVariables": ["João", "Empresa XYZ"]
  }'
```

> **Nota**: As variáveis são passadas em ordem ({{1}}, {{2}}, etc).

### Mensagem com Imagem

```bash
curl -X POST http://localhost:5000/api/v1/send \
  -H "X-Nexus-Token: sk_vendas_..." \
  -H "Content-Type: application/json" \
  -d '{
    "channelId": "uuid-do-canal",
    "to": "5511988887777",
    "type": "image",
    "content": "https://exemplo.com/imagem.jpg"
  }'
```

### Mensagem com Documento

```bash
curl -X POST http://localhost:5000/api/v1/send \
  -H "X-Nexus-Token: sk_vendas_..." \
  -H "Content-Type: application/json" \
  -d '{
    "channelId": "uuid-do-canal",
    "to": "5511988887777",
    "type": "document",
    "content": "https://exemplo.com/contrato.pdf"
  }'
```

### Incluindo Metadados Personalizados

Você pode incluir dados personalizados para rastreamento:

```bash
curl -X POST http://localhost:5000/api/v1/send \
  -H "X-Nexus-Token: sk_vendas_..." \
  -H "Content-Type: application/json" \
  -d '{
    "channelId": "uuid-do-canal",
    "to": "5511988887777",
    "type": "text",
    "content": "Seu pedido #12345 foi confirmado!",
    "metadata": {
      "orderId": "12345",
      "customerId": "C-001"
    }
  }'
```

### Resposta de Envio

```json
{
  "success": true,
  "data": {
    "messageId": "uuid-da-mensagem",
    "metaMessageId": "wamid.HBgLNTUxMTk5OTk5...",
    "status": "queued"
  }
}
```

### Status das Mensagens

- `queued`: Aguardando envio
- `sent`: Enviada ao WhatsApp
- `delivered`: Entregue ao destinatário
- `read`: Lida pelo destinatário
- `failed`: Falha no envio

---

## Recebendo Mensagens (Webhooks)

### Configuração do Webhook no Meta

1. URL: `https://seu-dominio.com/api/v1/webhooks/meta`
2. Token de verificação: Configure no seu servidor

### Fluxo de Recebimento

```
Cliente envia mensagem
        │
        ▼
    Meta WhatsApp
        │
        ▼
   NexusCore Webhook (/api/v1/webhooks/meta)
        │
        ▼
   Salva no banco de dados
        │
        ▼
   Encaminha para callback do departamento (se configurado)
```

### Consultando Mensagens Recebidas

```bash
curl http://localhost:5000/api/v1/messages \
  -H "X-Nexus-Token: sk_vendas_..."
```

**Resposta:**
```json
{
  "success": true,
  "data": [
    {
      "id": 1,
      "direction": "inbound",
      "contactPhone": "+5511988887777",
      "messageType": "text",
      "messageBody": "{\"body\": \"Olá, gostaria de informações\"}",
      "status": "received",
      "createdAt": "2025-11-26T12:00:00Z"
    },
    {
      "id": 2,
      "direction": "outbound",
      "contactPhone": "+5511988887777",
      "messageType": "text",
      "messageBody": "{\"body\": \"Olá! Como posso ajudar?\"}",
      "status": "delivered",
      "createdAt": "2025-11-26T12:01:00Z"
    }
  ]
}
```

---

## Usando o Dashboard Frontend

### Acessando o Dashboard

1. Abra o navegador e acesse: `http://localhost:5000`
2. Você verá a página de login

### Fazendo Login

1. Insira sua chave de API do departamento (ex: `sk_vendas_...`)
2. Clique em "Entrar"
3. Se a chave for válida, você será redirecionado ao dashboard

### Enviando Mensagens pelo Dashboard

1. **Selecione o canal** na barra lateral (número de telefone)
2. Escolha o tipo de mensagem:
   - **Texto**: Digite a mensagem diretamente
   - **Template**: Selecione um template e preencha as variáveis
3. **Preencha o destinatário** (número no formato +55...)
4. Clique em **"Enviar Mensagem"**

### Gerenciando Templates

1. Clique em **"Templates"** no menu lateral
2. Para criar: Clique em "Novo Template"
3. Preencha:
   - Nome do template
   - Conteúdo (use `{{variavel}}` para variáveis)
   - Categoria (marketing, transacional, utilidade)
4. Salve o template

### Visualizando Histórico

O histórico de mensagens é exibido na página principal do dashboard, mostrando:
- Mensagens enviadas e recebidas
- Status de cada mensagem
- Data e hora

---

## Integrando com Sistemas Terceiros

### Autenticação

Todas as requisições precisam do header:
```
X-Nexus-Token: sk_seu_departamento_chave_aqui
```

### Exemplo em Python

```python
import requests

API_KEY = "sk_vendas_aBcDeFgHiJkLmNoPqRsTuVwXyZ123456"
BASE_URL = "https://seu-dominio.com/api/v1"

headers = {
    "X-Nexus-Token": API_KEY,
    "Content-Type": "application/json"
}

# Enviar mensagem de texto
response = requests.post(
    f"{BASE_URL}/send",
    headers=headers,
    json={
        "channelId": "uuid-do-canal",
        "to": "5511988887777",
        "type": "text",
        "content": "Olá do Python!"
    }
)

print(response.json())

# Enviar mensagem com template
response = requests.post(
    f"{BASE_URL}/send",
    headers=headers,
    json={
        "channelId": "uuid-do-canal",
        "to": "5511988887777",
        "type": "template",
        "templateName": "boas_vindas",
        "templateVariables": ["João"]
    }
)

# Listar mensagens
response = requests.get(f"{BASE_URL}/messages", headers=headers)
messages = response.json()["data"]
for msg in messages:
    print(f"{msg['direction']}: {msg['content']}")

# Listar canais disponíveis
response = requests.get(f"{BASE_URL}/channels", headers=headers)
channels = response.json()["data"]
for ch in channels:
    print(f"Canal: {ch['phoneNumber']} (ID: {ch['id']})")
```

### Exemplo em JavaScript/Node.js

```javascript
const API_KEY = "sk_vendas_aBcDeFgHiJkLmNoPqRsTuVwXyZ123456";
const BASE_URL = "https://seu-dominio.com/api/v1";

// Enviar mensagem de texto
async function sendMessage(channelId, to, content) {
  const response = await fetch(`${BASE_URL}/send`, {
    method: "POST",
    headers: {
      "X-Nexus-Token": API_KEY,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      channelId: channelId,
      to: to,
      type: "text",
      content: content
    })
  });
  
  return response.json();
}

// Enviar template
async function sendTemplate(channelId, to, templateName, variables) {
  const response = await fetch(`${BASE_URL}/send`, {
    method: "POST",
    headers: {
      "X-Nexus-Token": API_KEY,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      channelId: channelId,
      to: to,
      type: "template",
      templateName: templateName,
      templateVariables: variables
    })
  });
  
  return response.json();
}

// Listar canais
async function getChannels() {
  const response = await fetch(`${BASE_URL}/channels`, {
    headers: { "X-Nexus-Token": API_KEY }
  });
  
  return response.json();
}

// Uso
const channels = await getChannels();
const channelId = channels.data[0].id; // Primeiro canal disponível

sendMessage(channelId, "5511988887777", "Olá do Node.js!")
  .then(result => console.log(result));

sendTemplate(channelId, "5511988887777", "boas_vindas", ["João"])
  .then(result => console.log(result));
```

### Exemplo em PHP

```php
<?php
$apiKey = "sk_vendas_aBcDeFgHiJkLmNoPqRsTuVwXyZ123456";
$baseUrl = "https://seu-dominio.com/api/v1";

// Enviar mensagem de texto
function sendMessage($channelId, $to, $content) {
    global $apiKey, $baseUrl;
    
    $data = [
        "channelId" => $channelId,
        "to" => $to,
        "type" => "text",
        "content" => $content
    ];
    
    $ch = curl_init("$baseUrl/send");
    curl_setopt($ch, CURLOPT_POST, true);
    curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($data));
    curl_setopt($ch, CURLOPT_HTTPHEADER, [
        "X-Nexus-Token: $apiKey",
        "Content-Type: application/json"
    ]);
    curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
    
    $response = curl_exec($ch);
    curl_close($ch);
    
    return json_decode($response, true);
}

// Enviar template
function sendTemplate($channelId, $to, $templateName, $variables) {
    global $apiKey, $baseUrl;
    
    $data = [
        "channelId" => $channelId,
        "to" => $to,
        "type" => "template",
        "templateName" => $templateName,
        "templateVariables" => $variables
    ];
    
    $ch = curl_init("$baseUrl/send");
    curl_setopt($ch, CURLOPT_POST, true);
    curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($data));
    curl_setopt($ch, CURLOPT_HTTPHEADER, [
        "X-Nexus-Token: $apiKey",
        "Content-Type: application/json"
    ]);
    curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
    
    $response = curl_exec($ch);
    curl_close($ch);
    
    return json_decode($response, true);
}

// Listar canais
function getChannels() {
    global $apiKey, $baseUrl;
    
    $ch = curl_init("$baseUrl/channels");
    curl_setopt($ch, CURLOPT_HTTPHEADER, [
        "X-Nexus-Token: $apiKey"
    ]);
    curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
    
    $response = curl_exec($ch);
    curl_close($ch);
    
    return json_decode($response, true);
}

// Uso
$channels = getChannels();
$channelId = $channels["data"][0]["id"];

$result = sendMessage($channelId, "5511988887777", "Olá do PHP!");
print_r($result);

$result = sendTemplate($channelId, "5511988887777", "boas_vindas", ["João"]);
print_r($result);
?>
```

### Exemplo em C# (.NET)

```csharp
using System.Net.Http;
using System.Text;
using System.Text.Json;

public class NexusCoreClient
{
    private readonly HttpClient _client;
    private readonly string _baseUrl;

    public NexusCoreClient(string apiKey, string baseUrl)
    {
        _client = new HttpClient();
        _client.DefaultRequestHeaders.Add("X-Nexus-Token", apiKey);
        _baseUrl = baseUrl;
    }

    public async Task<string> SendMessageAsync(string channelId, string to, string contentText)
    {
        var payload = new
        {
            channelId = channelId,
            to = to,
            type = "text",
            content = contentText
        };

        var content = new StringContent(
            JsonSerializer.Serialize(payload),
            Encoding.UTF8,
            "application/json"
        );

        var response = await _client.PostAsync($"{_baseUrl}/send", content);
        return await response.Content.ReadAsStringAsync();
    }

    public async Task<string> SendTemplateAsync(string channelId, string to, 
        string templateName, string[] variables)
    {
        var payload = new
        {
            channelId = channelId,
            to = to,
            type = "template",
            templateName = templateName,
            templateVariables = variables
        };

        var content = new StringContent(
            JsonSerializer.Serialize(payload),
            Encoding.UTF8,
            "application/json"
        );

        var response = await _client.PostAsync($"{_baseUrl}/send", content);
        return await response.Content.ReadAsStringAsync();
    }

    public async Task<string> GetChannelsAsync()
    {
        var response = await _client.GetAsync($"{_baseUrl}/channels");
        return await response.Content.ReadAsStringAsync();
    }
}

// Uso
var client = new NexusCoreClient(
    "sk_vendas_aBcDeFgHiJkLmNoPqRsTuVwXyZ123456",
    "https://seu-dominio.com/api/v1"
);

// Obter canais
var channelsJson = await client.GetChannelsAsync();
// Parsear e obter o ID do primeiro canal...
var channelId = "uuid-do-canal";

// Enviar mensagem de texto
var result = await client.SendMessageAsync(channelId, "5511988887777", "Olá do C#!");

// Enviar template
var templateResult = await client.SendTemplateAsync(
    channelId, 
    "5511988887777", 
    "boas_vindas", 
    new[] { "João" }
);
```

---

## Controle de Orçamento

### Definindo Orçamento

Ao criar o departamento, defina `monthlyBudgetLimit` (em centavos):

```bash
# R$ 500,00 de limite mensal
curl -X POST http://localhost:5000/api/v1/admin/departments \
  -H "X-Nexus-Admin-Token: sua_chave_admin" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Marketing",
    "monthlyBudgetLimit": 50000
  }'
```

### Atualizando Orçamento

```bash
curl -X PATCH http://localhost:5000/api/v1/admin/departments/uuid-do-departamento \
  -H "X-Nexus-Admin-Token: sua_chave_admin" \
  -H "Content-Type: application/json" \
  -d '{
    "monthlyBudgetLimit": 100000
  }'
```

### Consultando Orçamento

```bash
curl http://localhost:5000/api/v1/budget \
  -H "X-Nexus-Token: sk_marketing_..."
```

**Resposta:**
```json
{
  "success": true,
  "data": {
    "monthlyBudgetLimit": 50000,
    "spentCents": 12500,
    "remainingCents": 37500,
    "usagePercent": 25
  }
}
```

### Custo por Mensagem

O custo é calculado automaticamente baseado na tabela de preços da Meta:
- Mensagens de utilidade: ~R$ 0,25
- Mensagens de marketing: ~R$ 0,50
- Mensagens de autenticação: ~R$ 0,20

---

## Referência Completa da API

### Endpoints de Administrador

| Método | Endpoint | Descrição |
|--------|----------|-----------|
| POST | `/api/v1/admin/departments` | Criar departamento |
| GET | `/api/v1/admin/departments` | Listar departamentos |
| GET | `/api/v1/admin/departments/:id` | Detalhes do departamento |
| PATCH | `/api/v1/admin/departments/:id` | Atualizar departamento |
| DELETE | `/api/v1/admin/departments/:id` | Excluir departamento |

### Endpoints de Departamento

| Método | Endpoint | Descrição |
|--------|----------|-----------|
| POST | `/api/v1/channels` | Criar canal |
| GET | `/api/v1/channels` | Listar canais |
| GET | `/api/v1/channels/:id` | Detalhes do canal |
| PATCH | `/api/v1/channels/:id` | Atualizar canal |
| DELETE | `/api/v1/channels/:id` | Excluir canal |
| POST | `/api/v1/send` | Enviar mensagem |
| GET | `/api/v1/messages` | Listar mensagens |
| GET | `/api/v1/messages/:id` | Detalhes da mensagem |
| GET | `/api/v1/budget` | Consultar orçamento |
| POST | `/api/v1/templates` | Criar template |
| GET | `/api/v1/templates` | Listar templates |
| GET | `/api/v1/templates/:id` | Detalhes do template |
| PATCH | `/api/v1/templates/:id` | Atualizar template |
| DELETE | `/api/v1/templates/:id` | Excluir template |

### Códigos de Resposta

| Código | Significado |
|--------|-------------|
| 200 | Sucesso |
| 201 | Criado com sucesso |
| 400 | Requisição inválida |
| 401 | Não autenticado |
| 403 | Sem permissão |
| 404 | Não encontrado |
| 429 | Limite de orçamento atingido |
| 500 | Erro interno |

---

## Resumo: Passo a Passo Rápido

### Para o Administrador

1. Configure `ADMIN_API_KEY` nas variáveis de ambiente
2. Crie departamentos via API
3. Distribua as chaves de API para cada equipe

### Para os Departamentos

1. Receba sua chave de API do administrador
2. Registre seus canais (números de telefone) com as credenciais Meta
3. Comece a enviar mensagens!

### Para Integradores

1. Obtenha a chave de API do departamento
2. Use o header `X-Nexus-Token` em todas as requisições
3. Consulte esta documentação para os endpoints disponíveis

---

## Suporte

Em caso de dúvidas ou problemas:

1. Verifique os logs do servidor
2. Confira se as credenciais Meta estão corretas
3. Verifique se o número está verificado no WhatsApp Business
4. Consulte a documentação oficial da Meta: https://developers.facebook.com/docs/whatsapp

---

*Manual gerado para NexusCore Enterprise Gateway v1.0*
