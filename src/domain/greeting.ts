export function greeting(hour: number, name?: string): string {
  const text = hour < 5 || hour >= 18 ? 'Dobra večer' : hour < 10 ? 'Dobro jutro' : 'Dobar dan'
  return name ? `${text}, ${name}` : text
}
