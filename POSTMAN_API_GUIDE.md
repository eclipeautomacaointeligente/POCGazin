# 📮 Guia Completo - Testar NexusCore API com Postman

## 🔑 Informações Iniciais

**URL Base:** `https://[SEU-DOMINIO-REPLIT].replit.dev`

**Departamentos Disponíveis:**
- Departamento Principal - Editado
- Departamento RH

**Canal (Número WhatsApp):** `43988725535`

---

## 🎯 Parte 1: ENVIAR MENSAGEM (Departamento → WhatsApp)

### **Endpoint:** `POST /api/v1/send`

Este endpoint envia mensagens do departamento para contatos WhatsApp.

### **1. Configure o Postman**

#### Headers:
```
Content-Type: application/json
X-Nexus-Token: sk_departamento-principal-editado_[SUA_API_KEY]
```

> **🔐 Como obter a API Key:**
> 1. Acesse a interface do sistema
> 2. Faça login com seu departamento
> 3. A API key está salva no `localStorage` ou foi fornecida quando o departamento foi criado

### **2. Exemplo 1: Enviar Mensagem de Texto**

**URL:** `POST https://[SEU-DOMINIO].replit.dev/api/v1/send`

**Body (JSON):**
```json
{
  "to": "5543991404900",
  "type": "text",
  "content": "Olá! Esta é uma mensagem de teste enviada via Postman!",
  "channelId": "b0f76906-9217-45b0-8f99-ef68c8acc4fb"
}
```

**Resposta Esperada (202 Accepted):**
```json
{
  "success": true,
  "messageId": "abc123-def456-...",
  "status": "pendente"
}
```

### **3. Exemplo 2: Enviar Template**

**Body (JSON):**
```json
{
  "to": "5543991404900",
  "type": "template",
  "templateName": "hello_world",
  "channelId": "b0f76906-9217-45b0-8f99-ef68c8acc4fb"
}
```

**Resposta Esperada (202 Accepted):**
```json
{
  "success": true,
  "messageId": "xyz789-uvw012-...",
  "status": "pendente"
}
```

### **4. Exemplo 3: Template com Variáveis**

**Body (JSON):**
```json
{
  "to": "5543991404900",
  "type": "template",
  "templateName": "order_confirmation",
  "templateVariables": ["João Silva", "12345", "R$ 150,00"],
  "channelId": "b0f76906-9217-45b0-8f99-ef68c8acc4fb"
}
```

---

## 📥 Parte 2: SIMULAR RECEBIMENTO DE MENSAGEM (WhatsApp → Sistema)

### **Endpoint:** `POST /api/v1/webhooks/meta`

Este endpoint simula o recebimento de mensagens vindas do WhatsApp (webhook do Meta).

### **1. Configure o Postman**

#### Headers:
```
Content-Type: application/json
```

> **⚠️ Atenção:** Este endpoint NÃO requer autenticação com API Key, mas valida a assinatura do Meta em produção.

### **2. Exemplo: Simular Mensagem Recebida**

**URL:** `POST https://[SEU-DOMINIO].replit.dev/api/v1/webhooks/meta`

**Body (JSON):**
```json
{
  "object": "whatsapp_business_account",
  "entry": [
    {
      "id": "123456789",
      "changes": [
        {
          "value": {
            "messaging_product": "whatsapp",
            "metadata": {
              "display_phone_number": "43988725535",
              "phone_number_id": "845674905299326"
            },
            "contacts": [
              {
                "profile": {
                  "name": "João Cliente"
                },
                "wa_id": "554391404900"
              }
            ],
            "messages": [
              {
                "from": "554391404900",
                "id": "wamid.HBgMNTU0MzkxNDA0OTAwFQIAERgSMTIzNDU2Nzg5AA==",
                "timestamp": "1732723200",
                "type": "text",
                "text": {
                  "body": "Olá! Gostaria de informações sobre produtos."
                }
              }
            ]
          },
          "field": "messages"
        }
      ]
    }
  ]
}
```

**Resposta Esperada (200 OK):**
```json
{
  "success": true,
  "message": "Webhook processed successfully"
}
```

### **3. Verificar Mensagem no Sistema**

Após enviar o webhook, a mensagem deve aparecer:
1. **No banco de dados** - tabela `messages`
2. **Na interface web** - página "Mensagens"
3. **Abrindo a Janela CSW de 24h** - permitindo respostas gratuitas

---

## 📊 Parte 3: VERIFICAR MENSAGENS

### **Endpoint:** `GET /api/v1/messages`

Liste todas as mensagens do departamento.

#### Headers:
```
X-Nexus-Token: sk_departamento-principal-editado_[SUA_API_KEY]
```

**URL:** `GET https://[SEU-DOMINIO].replit.dev/api/v1/messages`

**Resposta Esperada (200 OK):**
```json
{
  "success": true,
  "data": [
    {
      "id": "abc123...",
      "to": "5543991404900",
      "from": null,
      "type": "text",
      "content": "Olá! Esta é uma mensagem de teste...",
      "status": "delivered",
      "direction": "outbound",
      "costCents": 0,
      "isFree": true,
      "createdAt": "2025-11-27T14:00:00.000Z"
    },
    {
      "id": "xyz789...",
      "to": null,
      "from": "554391404900",
      "type": "text",
      "content": "Olá! Gostaria de informações...",
      "status": "received",
      "direction": "inbound",
      "costCents": 0,
      "isFree": true,
      "createdAt": "2025-11-27T14:05:00.000Z"
    }
  ]
}
```

---

## 🧪 FLUXO COMPLETO DE TESTE

### **Cenário 1: Teste CSW (Janela de 24h)**

1. **Envie um template** (sempre permitido)
   ```
   POST /api/v1/send
   { "to": "5543991404900", "type": "template", "templateName": "hello_world", ... }
   ```

2. **Simule resposta do cliente** (abre janela CSW)
   ```
   POST /api/v1/webhooks/meta
   { mensagem inbound do cliente }
   ```

3. **Envie mensagem comum** (dentro de 24h = GRÁTIS)
   ```
   POST /api/v1/send
   { "to": "5543991404900", "type": "text", "content": "...", ... }
   ```

4. **Verifique o custo** - deve ser `0` (grátis dentro da janela CSW)
   ```
   GET /api/v1/messages
   ```

### **Cenário 2: Teste Fora da Janela CSW**

1. **Aguarde 24h** (ou altere o timestamp no banco)

2. **Envie mensagem comum** (fora de 24h = COBRA)
   ```
   POST /api/v1/send
   { "to": "5543991404900", "type": "text", "content": "...", ... }
   ```

3. **Verifique o custo** - deve ter `costCents > 0`

---

## 🔍 DICAS DE DEBUG

### **Ver logs no sistema:**
Acompanhe os logs no terminal do Replit:
```
[PricingEngine] Checking CSW for contact: 554391404900
[PricingEngine] Within 24h CSW: true
[Dept:xxx] Message sent successfully: abc123...
```

### **Verificar banco de dados:**
```sql
-- Ver últimas mensagens
SELECT id, direction, from_number, to_number, status, cost_cents, is_free, created_at 
FROM messages 
ORDER BY created_at DESC 
LIMIT 10;
```

### **Testar normalização de telefone:**
O sistema aceita ambos formatos:
- ✅ `5543991404900` (13 dígitos) → normaliza para `554391404900`
- ✅ `554391404900` (12 dígitos) → mantém como está

---

## ❌ ERROS COMUNS

### **1. "Autenticação inválida"**
- ✅ Verifique se o header `X-Nexus-Token` está correto
- ✅ Confirme que a API key começa com `sk_`

### **2. "Canal não encontrado"**
- ✅ Use o `channelId` correto: `b0f76906-9217-45b0-8f99-ef68c8acc4fb`
- ✅ Verifique se o canal pertence ao seu departamento

### **3. "Webhook inválido"**
- ✅ Verifique se o `phone_number_id` está correto no payload
- ✅ Certifique-se de que o formato do payload está correto (JSON válido)

### **4. "CSW não funcionando"**
- ✅ Certifique-se de que a mensagem INBOUND foi recebida primeiro
- ✅ Verifique se não passou 24h desde a última mensagem inbound
- ✅ Confira os logs para ver `[PricingEngine] Within 24h CSW: true`

---

## 📚 REFERÊNCIAS RÁPIDAS

### **Formatos de Número:**
- **Brasil:** `55` + `DDD (2 dígitos)` + `número (8-9 dígitos)`
- **Exemplo:** `5543991404900` ou `554391404900`

### **Status de Mensagem:**
- `pendente` → Aguardando processamento
- `sent` → Enviada para o Meta
- `delivered` → Entregue ao destinatário
- `read` → Lida pelo destinatário
- `failed` → Falha no envio

### **Direção:**
- `outbound` → Enviada pelo sistema
- `inbound` → Recebida do WhatsApp

---

🎉 **Pronto!** Agora você pode testar toda a API no Postman!
