// src/slippage.ts — Slippage enforcement

import { SimulationResult } from './simulate';

export interface SlippageCheckResult {
  ok: boolean;
  actualSlippage: number; // in basis points
  maxSlippage: number; // in basis points
  reason?: string;
}

/**
 * SlippageGuard — compares simulated output against expected output
 * and rejects if slippage exceeds the configured cap.
 */
export class SlippageGuard {
  /**
   * Check whether the simulation's slippage is within limits.
   * @param simulation  The simulation result containing predictedOut & priceImpact
   * @param expectedOut The amount the agent expected to receive
   * @param maxSlippageBps  Maximum acceptable slippage in basis points
   */
  check(
    simulation: SimulationResult,
    expectedOut: string,
    maxSlippageBps: number
  ): SlippageCheckResult {
    // If simulation failed, slippage check is moot
    if (!simulation.success) {
      return {
        ok: false,
        actualSlippage: 0,
        maxSlippage: maxSlippageBps,
        reason: `Simulation failed: ${simulation.error || 'unknown error'}`,
      };
    }

    let actualSlippage: number;
    try {
      actualSlippage = this.calculateSlippage(expectedOut, simulation.predictedOut);
    } catch {
      return {
        ok: false,
        actualSlippage: 0,
        maxSlippage: maxSlippageBps,
        reason: 'Could not read expected or predicted output amount',
      };
    }

    const ok = actualSlippage <= maxSlippageBps;

    return {
      ok,
      actualSlippage,
      maxSlippage: maxSlippageBps,
      reason: ok
        ? undefined
        : `Slippage ${actualSlippage} bps exceeds max ${maxSlippageBps} bps`,
    };
  }

  /**
   * Calculate slippage in basis points: how far the actual amount falls short
   * of the expected one. Receiving more than expected is not slippage (0).
   * slippage = max(expected - actual, 0) / expected * 10000, rounded up so a
   * shortfall just over the cap is not read as being at the cap.
   * Throws if either amount is not a whole number.
   */
  calculateSlippage(expected: string, actual: string): number {
    if (!expected || expected === '0') return 0;
    const expectedBn = BigInt(expected);
    const actualBn = BigInt(actual);
    if (expectedBn <= 0n) return 0;

    const shortfall = expectedBn > actualBn ? expectedBn - actualBn : 0n;
    return Number((shortfall * 10000n + expectedBn - 1n) / expectedBn);
  }
}
