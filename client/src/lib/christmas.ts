/**
 * Tema natalizio stagionale: attivo dal 1° dicembre al 6 gennaio inclusi,
 * così si spegne da solo dopo l'Epifania senza bisogno di un nuovo deploy.
 */
export function isChristmasSeason(date: Date = new Date()): boolean {
  const month = date.getMonth(); // 0 = gennaio, 11 = dicembre
  const day = date.getDate();
  if (month === 11) return true;
  if (month === 0 && day <= 6) return true;
  return false;
}
