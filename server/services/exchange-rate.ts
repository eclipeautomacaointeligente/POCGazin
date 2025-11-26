/**
 * Exchange Rate Service
 * Obtém taxa de câmbio USD->BRL do Banco Central do Brasil
 */

interface ExchangeRateResponse {
  rate: number; // Taxa de conversão USD para BRL
  date: string; // Data da cotação
}

let cachedRate: { rate: number; timestamp: number } | null = null;
const CACHE_DURATION = 60 * 60 * 1000; // 1 hora em millisegundos

/**
 * Obtém taxa de câmbio USD->BRL
 * Cache de 1 hora para evitar múltiplas requisições
 */
export async function getUSDtoBRL(): Promise<number> {
  // Verificar cache
  if (cachedRate && Date.now() - cachedRate.timestamp < CACHE_DURATION) {
    console.log(`[ExchangeRate] Using cached rate: ${cachedRate.rate}`);
    return cachedRate.rate;
  }

  try {
    // API pública do Banco Central do Brasil
    // Endpoint: PTAX (taxa de câmbio oficial)
    const today = new Date();
    const dateStr = today.toISOString().split('T')[0].replace(/-/g, ''); // YYYYMMDD

    const url = `https://olinda.bcb.gov.br/olinda/servico/PTAX/versao/v1/odata/CotacaoDolarDia(dataCotacao=@dataCotacao)?@dataCotacao='${dateStr.slice(4,6)}-${dateStr.slice(6,8)}-${dateStr.slice(0,4)}'&$format=json`;

    const response = await fetch(url);
    
    if (!response.ok) {
      throw new Error(`BCB API error: ${response.status}`);
    }

    const data = await response.json();
    
    if (data.value && data.value.length > 0) {
      // Usar cotação de compra
      const rate = data.value[0].cotacaoCompra as number;
      
      console.log(`[ExchangeRate] Fetched new rate from BCB: ${rate}`);
      
      // Atualizar cache
      cachedRate = {
        rate,
        timestamp: Date.now()
      };
      
      return rate;
    }

    // Se não há cotação para hoje, usar fallback
    throw new Error('No exchange rate data available');

  } catch (error) {
    console.error('[ExchangeRate] Error fetching rate:', error);
    
    // Fallback: taxa estimada (atualizar manualmente se necessário)
    const fallbackRate = 5.25;
    console.warn(`[ExchangeRate] Using fallback rate: ${fallbackRate}`);
    
    // Cachear fallback também
    cachedRate = {
      rate: fallbackRate,
      timestamp: Date.now()
    };
    
    return fallbackRate;
  }
}

/**
 * Converte valor de USD centavos para BRL centavos
 * @param usdCents - Valor em centavos de dólar
 * @returns Valor em centavos de real
 */
export async function convertUSDtoBRL(usdCents: number): Promise<{ brlCents: number; exchangeRate: string }> {
  const rate = await getUSDtoBRL();
  const usdDollars = usdCents / 100; // Converter centavos para dólares
  const brlReais = usdDollars * rate; // Converter para reais
  const brlCents = Math.round(brlReais * 100); // Converter para centavos

  return {
    brlCents,
    exchangeRate: rate.toFixed(4) // Salvar com 4 casas decimais
  };
}

/**
 * Formata valor em BRL centavos para string formatada
 * @param brlCents - Valor em centavos de real
 * @returns String formatada (ex: "R$ 52,50")
 */
export function formatBRL(brlCents: number): string {
  const reais = brlCents / 100;
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL'
  }).format(reais);
}
