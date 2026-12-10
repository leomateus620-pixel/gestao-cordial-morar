# src/lib/agenciamentos

- Agency bonuses: membership lives in agenciamento_bonus_items (one active bonus per agenciamento), written only by agenciamento_bonus_recalc / agenciamento_bonus_swap_item; approved/paid bonuses are frozen, pending ones are never auto-cancelled while a valid item remains, and status changes go through the status guard trigger — why: counts alone could not show or swap the properties behind a bonus.
