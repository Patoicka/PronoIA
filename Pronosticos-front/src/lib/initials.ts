/** Iniciales del avatar a partir del nombre: «Isaac Alejandro» → «IA», «Ana» → «A». */
export function initialsOf(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0] ?? '')
    .join('')
    .toUpperCase();
}
