// Helpers compartidos de parsing de flags para comandos CLI.

export function flagValue(args, flag) {
  const i = args.indexOf(flag)
  return i >= 0 && args[i + 1] ? args[i + 1] : null
}
