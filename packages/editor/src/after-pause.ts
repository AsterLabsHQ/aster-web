function afterPause(deliver: () => void) {
  const timer = setTimeout(deliver, 300)
  return () => {
    clearTimeout(timer)
  }
}

export { afterPause }
