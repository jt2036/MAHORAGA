/**
 * Quick local test: quote a Base swap via 0x.
 * Does NOT execute a trade.
 *
 * Usage:
 *   BASE_PRIVATE_KEY=0x... node --loader tsx scripts/base-swap-quote.ts USDC WETH 25
 */

import { privateKeyToAccount } from "viem/accounts";
import { getToken, parseTokenAmount, quoteSwap0x, formatTokenAmount } from "../src/providers/onchain/base";

async function main() {
  const [sellSym, buySym, amountStr] = process.argv.slice(2);
  if (!sellSym || !buySym || !amountStr) {
    console.error("Usage: base-swap-quote.ts <SELL> <BUY> <AMOUNT>");
    process.exit(2);
  }

  const pk = process.env.BASE_PRIVATE_KEY as `0x${string}` | undefined;
  if (!pk) throw new Error("BASE_PRIVATE_KEY required (used only to derive taker address for quote)");

  const taker = privateKeyToAccount(pk).address;
  const sellToken = getToken(sellSym);
  const buyToken = getToken(buySym);
  const sellAmount = parseTokenAmount(sellToken, amountStr);

  const q = await quoteSwap0x({ sellToken, buyToken, sellAmount, takerAddress: taker, slippageBps: 50 });

  console.log("taker", taker);
  console.log("sell", sellToken.symbol, amountStr);
  console.log("buyAmount", q.buyAmount);
  console.log("est buy", formatTokenAmount(buyToken, BigInt(q.buyAmount)));
  console.log("tx.to", q.to);
  console.log("tx.value", q.value);
  console.log("allowanceTarget", q.allowanceTarget);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
