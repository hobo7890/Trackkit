-- Geteilte Splits nur noch mit Freunden: Einladungslinks lassen sich nicht mehr einlösen
revoke execute on function public.claim_split_slot(text) from public, anon, authenticated;
