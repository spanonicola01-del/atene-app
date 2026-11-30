-- Regole di accesso (Row Level Security). Si applica dopo …_schema.sql.
-- ---------------------------------------------------------------- accesso (RLS)
-- Regola unica: posso leggere un oggetto se posso leggere il suo progetto; scrivere se ho 'edit'.
create or replace function project_level(p uuid) returns access_level
language sql stable security definer set search_path = public as $$
  select case
    when pr.owner_id = auth.uid() then 'full'::access_level
    when exists (select 1 from team_members tm where tm.team_id = pr.team_id and tm.user_id = auth.uid()
                 and tm.role in ('owner','admin')) then 'full'
    else coalesce(
      (select pm.level from project_members pm where pm.project_id = pr.id and pm.user_id = auth.uid()),
      case when pr.visibility = 'team' and exists
        (select 1 from team_members tm where tm.team_id = pr.team_id and tm.user_id = auth.uid())
        then 'edit'::access_level end)
  end
  from projects pr where pr.id = p
$$;

create or replace function is_team_member(t uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from team_members where team_id = t and user_id = auth.uid())
$$;

alter table teams enable row level security;
alter table profiles enable row level security;
alter table team_members enable row level security;
alter table invitations enable row level security;
alter table projects enable row level security;
alter table project_members enable row level security;
alter table folders enable row level security;
alter table documents enable row level security;
alter table document_chunks enable row level security;
alter table chats enable row level security;
alter table chat_shares enable row level security;
alter table messages enable row level security;
alter table citations enable row level security;
alter table research_prefs enable row level security;
alter table playbooks enable row level security;
alter table topics enable row level security;
alter table positions enable row level security;
alter table rules enable row level security;
alter table review_runs enable row level security;
alter table review_run_documents enable row level security;
alter table topic_results enable row level security;
alter table rule_results enable row level security;
alter table drafting_templates enable row level security;
alter table drafts enable row level security;
alter table draft_versions enable row level security;
alter table stars enable row level security;
alter table notifications enable row level security;
alter table device_tokens enable row level security;
alter table case_decisions enable row level security;
alter table case_headnotes enable row level security;   -- scrive solo il job di sincronizzazione

create policy own_profile on profiles for all using (id = auth.uid()) with check (id = auth.uid());
create policy own_prefs   on research_prefs for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy own_stars   on stars for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy headnote_read on case_headnotes for select using (auth.uid() is not null);
create policy case_read on case_decisions for select using (auth.uid() is not null);  -- dati pubblici
create policy own_devices on device_tokens for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy own_notif   on notifications for select using (user_id = auth.uid());
create policy team_read   on teams for select using (is_team_member(id));
create policy team_members_read on team_members for select using (is_team_member(team_id));
create or replace function is_team_admin(t uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from team_members where team_id = t and user_id = auth.uid() and role in ('owner','admin'))
$$;
create policy inv_admin on invitations for all using (is_team_admin(team_id))
  with check (is_team_admin(team_id) and invited_by = auth.uid());

create policy project_read  on projects for select using (project_level(id) is not null);
create policy project_ins   on projects for insert with check (owner_id = auth.uid() and is_team_member(team_id));
create policy project_upd   on projects for update using (project_level(id) in ('edit','full'));
create policy project_del   on projects for delete using (project_level(id) = 'full');
create policy pm_read       on project_members for select using (project_level(project_id) is not null);
create policy pm_write      on project_members for all using (project_level(project_id) = 'full')
                                               with check (project_level(project_id) = 'full');

create policy folder_read   on folders   for select using (project_level(project_id) is not null);
create policy folder_write  on folders   for all using (project_level(project_id) in ('edit','full'))
                                         with check (project_level(project_id) in ('edit','full'));
create policy doc_read      on documents for select using (project_level(project_id) is not null);
create policy doc_write     on documents for all using (project_level(project_id) in ('edit','full'))
                                         with check (project_level(project_id) in ('edit','full'));
create policy chunk_read    on document_chunks for select using (
  exists (select 1 from documents d where d.id = document_id and project_level(d.project_id) is not null));

-- chat: private per default anche in un progetto condiviso.
-- Le funzioni security definer evitano la ricorsione tra le policy di chats e chat_shares.
create or replace function is_chat_owner(c uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from chats where id = c and owner_id = auth.uid())
$$;
create or replace function is_chat_shared_with_me(c uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from chat_shares where chat_id = c and user_id = auth.uid())
$$;
create policy chat_read  on chats for select using (owner_id = auth.uid() or is_chat_shared_with_me(id));
create policy chat_write on chats for all using (owner_id = auth.uid())
  with check (owner_id = auth.uid() and project_level(project_id) is not null);
create policy chat_shares_owner on chat_shares for all using (is_chat_owner(chat_id))
  with check (is_chat_owner(chat_id));
create policy chat_shares_mine on chat_shares for select using (user_id = auth.uid());
create policy msg_read   on messages for select using (exists (select 1 from chats c where c.id = chat_id));
create policy msg_insert on messages for insert with check (
  role = 'user' and exists (select 1 from chats c where c.id = chat_id and c.owner_id = auth.uid()));
create policy cit_read   on citations for select using (exists (select 1 from messages m where m.id = message_id));

-- playbook: del team se visibility = team, altrimenti del proprietario
create policy pb_read  on playbooks for select using (
  owner_id = auth.uid() or (visibility = 'team' and is_team_member(team_id)));
create policy pb_write on playbooks for all using (owner_id = auth.uid())
  with check (owner_id = auth.uid() and is_team_member(team_id));
create policy topic_rw on topics for all using (
  exists (select 1 from playbooks p where p.id = playbook_id))
  with check (exists (select 1 from playbooks p where p.id = playbook_id and p.owner_id = auth.uid()));
create policy pos_rw on positions for all using (
  exists (select 1 from topics t where t.id = topic_id))
  with check (exists (select 1 from topics t join playbooks p on p.id = t.playbook_id
                      where t.id = topic_id and p.owner_id = auth.uid()));
create policy rule_rw on rules for all using (
  exists (select 1 from positions p where p.id = position_id))
  with check (exists (select 1 from positions po join topics t on t.id = po.topic_id
                      join playbooks p on p.id = t.playbook_id
                      where po.id = position_id and p.owner_id = auth.uid()));

-- review: visibili a chi vede il progetto; scritte solo dal job (service role)
create policy run_read  on review_runs for select using (project_level(project_id) is not null);
create policy rrd_read  on review_run_documents for select using (exists (select 1 from review_runs r where r.id = run_id));
create policy tr_read   on topic_results for select using (exists (select 1 from review_runs r where r.id = run_id));
create policy rr_read   on rule_results  for select using (exists (select 1 from review_runs r where r.id = run_id));

create policy tpl_read  on drafting_templates for select using (
  owner_id = auth.uid() or (visibility = 'team' and is_team_member(team_id)));
create policy tpl_write on drafting_templates for all using (owner_id = auth.uid())
  with check (owner_id = auth.uid() and is_team_member(team_id));
create policy draft_read  on drafts for select using (exists (select 1 from documents d where d.id = document_id));
create policy draft_write on drafts for update using (
  exists (select 1 from documents d where d.id = document_id and project_level(d.project_id) in ('edit','full')));
create policy dv_read  on draft_versions for select using (exists (select 1 from drafts d where d.id = draft_id));
create policy dv_write on draft_versions for insert with check (
  author_id = auth.uid() and exists (select 1 from drafts d join documents doc on doc.id = d.document_id
                                     where d.id = draft_id and project_level(doc.project_id) in ('edit','full')));
