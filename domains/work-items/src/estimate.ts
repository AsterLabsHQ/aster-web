const amount = /^\d{1,4}(?:\.\d{1,2})?$/

// Hours with at most two decimals. An empty text clears the estimate.
export function isEstimate(value: string) {
  return value === '' || amount.test(value)
}
