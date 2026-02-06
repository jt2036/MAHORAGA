import { createPublicClient, createWalletClient, http, parseUnits, formatUnits, type Hex } from "viem";
import { base } from "viem/chains";
import type { Env } from "../../env";

// Minimal Base onchain swapper using the 0x swap API.
//
// Scope (intentional):
// - spot swaps only (no options)
// - allowlist-only tokens
// - local custody (private key)
//
// NOTE: This is an execution primitive, not a full replacement for Alpaca yet.

export type Token = {
  symbol: string;
  address: Hex;
  decimals: number;
};

export const TOKENS: Record<string, Token> = {
  // Base USDC (native):
  USDC: { symbol: "USDC", address: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913", decimals: 6 },
  WETH: { symbol: "WETH", address: "0x4200000000000000000000000000000000000006", decimals: 18 },
  cbBTC: { symbol: "cbBTC", address: "0xcbB7C00000000000000000000000000000000000", decimals: 8 },
};

export type BaseSwapQuote = {
  to: Hex;
  data: Hex;
  value: Hex;
  gas?: string;
  gasPrice?: string;
  buyAmount: string;
  sellAmount: string;
  allowanceTarget?: Hex;
};

function normalizeSymbol(sym: string): string {
  return sym.trim().toUpperCase();
}

export function createBaseClients(env: Env) {
  const rpcUrl = env.BASE_RPC_URL || "https://mainnet.base.org";
  const privateKey = env.BASE_PRIVATE_KEY as Hex | undefined;
  if (!privateKey) throw new Error("BASE_PRIVATE_KEY is required for local custody mode");

  const transport = http(rpcUrl);

  const publicClient = createPublicClient({ chain: base, transport });
  const walletClient = createWalletClient({ chain: base, transport, account: privateKey });

  return { publicClient, walletClient };
}

export async function quoteSwap0x(params: {
  sellToken: Token;
  buyToken: Token;
  sellAmount: bigint;
  takerAddress: Hex;
  slippageBps?: number;
}): Promise<BaseSwapQuote> {
  const { sellToken, buyToken, sellAmount, takerAddress } = params;
  const slippage = params.slippageBps ?? 50;

  const url = new URL("https://api.0x.org/swap/permit2/quote");
  url.searchParams.set("chainId", String(base.id));
  url.searchParams.set("sellToken", sellToken.address);
  url.searchParams.set("buyToken", buyToken.address);
  url.searchParams.set("sellAmount", sellAmount.toString());
  url.searchParams.set("taker", takerAddress);
  url.searchParams.set("slippageBps", String(slippage));

  const res = await fetch(url.toString(), {
    headers: { "accept": "application/json" },
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`0x quote failed (${res.status}): ${text.slice(0, 300)}`);
  }
  const j = (await res.json()) as any;

  return {
    to: j.transaction?.to,
    data: j.transaction?.data,
    value: j.transaction?.value ?? "0x0",
    gas: j.transaction?.gas,
    gasPrice: j.transaction?.gasPrice,
    buyAmount: j.buyAmount,
    sellAmount: j.sellAmount,
    allowanceTarget: j.issues?.allowance?.spender,
  };
}

export function parseTokenAmount(token: Token, amount: string): bigint {
  return parseUnits(amount, token.decimals);
}

export function formatTokenAmount(token: Token, amount: bigint): string {
  return formatUnits(amount, token.decimals);
}

export function getToken(sym: string): Token {
  const key = normalizeSymbol(sym);
  const t = TOKENS[key];
  if (!t) throw new Error(`Token not allowlisted: ${sym}`);
  return t;
}
