-- El toggle de favoritas (src/pages/api/favorites.ts) hace upsert sobre
-- favorito con onConflict (id_usuario, id_promo). Re-agregar una promo que ya
-- se había quitado antes pasa por la rama UPDATE del upsert, y sin policy ni
-- grant de update fallaba con "permission denied". Se habilita update para el
-- dueño del favorito, igual que select/insert/delete.

create policy "usuarios pueden editar sus favoritos"
on public.favorito
for update
to authenticated
using (id_usuario = (select auth.uid()))
with check (id_usuario = (select auth.uid()));

grant update on table public.favorito to authenticated;