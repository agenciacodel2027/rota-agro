-- =====================================================================
--  PLATAFORMA ROTA — banco de dados (Supabase)
--  Como usar: Supabase > SQL Editor > New query > cole tudo > Run.
--  Pode rodar de novo sem estragar nada (só recria as regras).
--  Regras de segurança:
--   * cliente só entra depois que a equipe libera (aprovado = true);
--   * cliente vê as ofertas abertas e fechadas, mas nunca quem ofertou;
--   * cliente só vê as próprias propostas; a equipe vê tudo;
--   * oferta de cliente entra "em conferência" e só a equipe solta na mesa;
--   * ninguém se dá acesso de equipe sozinho.
-- =====================================================================

create table if not exists public.perfis (
  id uuid primary key references auth.users on delete cascade,
  nome text not null default '',
  telefone text default '',
  cidade text default '',
  tipo text default 'produtor' check (tipo in ('produtor','comprador','ambos')),
  documento text default '',
  aprovado boolean not null default false,
  equipe boolean not null default false,
  criado_em timestamptz not null default now()
);

create table if not exists public.ofertas (
  id bigint generated always as identity primary key,
  autor uuid not null default auth.uid() references public.perfis on delete cascade,
  lado text not null check (lado in ('venda','compra')),
  produto text not null,
  sacas numeric not null check (sacas > 0),
  preco numeric,
  modalidade text not null default 'fisico' check (modalidade in ('fisico','futuro','barter')),
  entrega text default '',
  cidade text default '',
  frete text default 'FOB',
  validade date,
  obs text default '',
  situacao text not null default 'analise' check (situacao in ('analise','aberta','fechada','cancelada')),
  da_rota boolean not null default false,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create table if not exists public.propostas (
  id bigint generated always as identity primary key,
  oferta_id bigint not null references public.ofertas on delete cascade,
  autor uuid not null default auth.uid() references public.perfis on delete cascade,
  preco numeric not null,
  sacas numeric not null check (sacas > 0),
  obs text default '',
  no_preco boolean not null default false,
  situacao text not null default 'enviada' check (situacao in ('enviada','contraproposta','aceita','recusada','fechada')),
  contra_preco numeric,
  resposta text default '',
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

-- quem já criou o banco antes: libera a troca por insumo (barter)
alter table public.ofertas drop constraint if exists ofertas_modalidade_check;
alter table public.ofertas add constraint ofertas_modalidade_check check (modalidade in ('fisico','futuro','barter'));

create index if not exists ofertas_situacao on public.ofertas (situacao);
create index if not exists propostas_oferta on public.propostas (oferta_id);
create index if not exists propostas_autor on public.propostas (autor);

-- quem é da equipe / quem está liberado (sem recursão nas regras)
create or replace function public.eh_equipe() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select equipe from public.perfis where id = auth.uid()), false)
$$;
create or replace function public.eh_liberado() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select aprovado or equipe from public.perfis where id = auth.uid()), false)
$$;

-- perfil criado sozinho no cadastro, com os dados do formulário
create or replace function public.novo_perfil() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.perfis (id, nome, telefone, cidade, tipo, documento)
  values (new.id,
          coalesce(new.raw_user_meta_data->>'nome', ''),
          coalesce(new.raw_user_meta_data->>'telefone', ''),
          coalesce(new.raw_user_meta_data->>'cidade', ''),
          case when new.raw_user_meta_data->>'tipo' in ('produtor','comprador','ambos') then new.raw_user_meta_data->>'tipo' else 'produtor' end,
          coalesce(new.raw_user_meta_data->>'documento', ''))
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists ao_cadastrar on auth.users;
create trigger ao_cadastrar after insert on auth.users for each row execute function public.novo_perfil();

-- cliente não muda o próprio acesso
create or replace function public.trava_perfil() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not public.eh_equipe() then
    new.aprovado := old.aprovado; new.equipe := old.equipe; new.id := old.id; new.criado_em := old.criado_em;
  end if;
  return new;
end $$;
drop trigger if exists trava_perfil on public.perfis;
create trigger trava_perfil before update on public.perfis for each row execute function public.trava_perfil();

-- oferta de cliente: sempre passa pela conferência; só pode cancelar a própria
create or replace function public.trava_oferta() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not public.eh_equipe() then
    if tg_op = 'INSERT' then
      new.autor := auth.uid(); new.situacao := 'analise'; new.da_rota := false;
    else
      new.autor := old.autor; new.da_rota := old.da_rota; new.criado_em := old.criado_em;
      if old.situacao in ('fechada','cancelada') then raise exception 'Esta oferta já foi encerrada.'; end if;
      if new.situacao <> 'cancelada' then new.situacao := 'analise'; end if;
    end if;
  end if;
  new.atualizado_em := now();
  return new;
end $$;
drop trigger if exists trava_oferta on public.ofertas;
create trigger trava_oferta before insert or update on public.ofertas for each row execute function public.trava_oferta();

-- proposta de cliente: só em oferta aberta; depois, só aceita ou recusa a contraproposta
create or replace function public.trava_proposta() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not public.eh_equipe() then
    if tg_op = 'INSERT' then
      if not exists (select 1 from public.ofertas o where o.id = new.oferta_id and o.situacao = 'aberta' and o.autor <> auth.uid()) then
        raise exception 'Esta oferta não está aberta para proposta.';
      end if;
      new.autor := auth.uid(); new.situacao := 'enviada'; new.contra_preco := null; new.resposta := '';
    else
      if old.situacao <> 'contraproposta' or new.situacao not in ('aceita','recusada') then
        raise exception 'Só dá para aceitar ou recusar a contraproposta da Rota.';
      end if;
      new := old_com_situacao(old, new.situacao);
    end if;
  end if;
  new.atualizado_em := now();
  return new;
end $$;

-- ajuda: copia a proposta antiga mudando só a situação
create or replace function public.old_com_situacao(o public.propostas, s text) returns public.propostas
language plpgsql immutable as $$
begin
  o.situacao := s;
  return o;
end $$;

drop trigger if exists trava_proposta on public.propostas;
create trigger trava_proposta before insert or update on public.propostas for each row execute function public.trava_proposta();

-- ---------------- regras de leitura e escrita (RLS) ----------------
alter table public.perfis enable row level security;
alter table public.ofertas enable row level security;
alter table public.propostas enable row level security;

drop policy if exists perfis_ver on public.perfis;
drop policy if exists perfis_mudar on public.perfis;
create policy perfis_ver on public.perfis for select using (id = auth.uid() or public.eh_equipe());
create policy perfis_mudar on public.perfis for update using (id = auth.uid() or public.eh_equipe());

drop policy if exists ofertas_ver on public.ofertas;
drop policy if exists ofertas_criar on public.ofertas;
drop policy if exists ofertas_mudar on public.ofertas;
create policy ofertas_ver on public.ofertas for select using (
  public.eh_equipe() or autor = auth.uid() or (public.eh_liberado() and situacao in ('aberta','fechada')));
create policy ofertas_criar on public.ofertas for insert with check (public.eh_liberado());
create policy ofertas_mudar on public.ofertas for update using (public.eh_equipe() or autor = auth.uid());

drop policy if exists propostas_ver on public.propostas;
drop policy if exists propostas_criar on public.propostas;
drop policy if exists propostas_mudar on public.propostas;
create policy propostas_ver on public.propostas for select using (public.eh_equipe() or autor = auth.uid());
create policy propostas_criar on public.propostas for insert with check (public.eh_liberado());
create policy propostas_mudar on public.propostas for update using (public.eh_equipe() or autor = auth.uid());

-- ---------------- mapa do site: só números por cidade, nenhum nome ----------------
-- cada cliente liberado e cada negócio fechado aparecem sozinhos no mapa do site
create or replace function public.mapa_publico()
returns table (cidade text, clientes bigint, negocios bigint, sacas numeric)
language sql stable security definer set search_path = public as $$
  with c as (
    select initcap(trim(cidade)) as cidade, count(*) as clientes
    from public.perfis where aprovado and not equipe and trim(coalesce(cidade,'')) <> '' group by 1
  ), n as (
    select initcap(trim(cidade)) as cidade, count(*) as negocios, sum(sacas) as sacas
    from public.ofertas where situacao = 'fechada' and trim(coalesce(cidade,'')) <> '' group by 1
  )
  select coalesce(c.cidade, n.cidade), coalesce(c.clientes, 0), coalesce(n.negocios, 0), coalesce(n.sacas, 0)
  from c full join n on n.cidade = c.cidade
$$;
revoke all on function public.mapa_publico() from public;
grant execute on function public.mapa_publico() to anon, authenticated;

-- =====================================================================
--  DEPOIS DE RODAR: cadastre-se na plataforma com o e-mail do Emanuel,
--  confirme o e-mail e rode só a linha abaixo (troque o e-mail):
--
--  update public.perfis set equipe = true, aprovado = true
--  where id = (select id from auth.users where email = 'contato@rotaagronegocios.com.br');
-- =====================================================================
