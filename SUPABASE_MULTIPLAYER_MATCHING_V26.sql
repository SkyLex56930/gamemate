-- Apply the platform groups to the existing matching function. Keep v24 privacy
-- checks, the function signature, grants and score calculation intact.
do $migration$
declare
  target regprocedure := 'public.find_mates_smart_v7(bigint,bigint,boolean,boolean,boolean,boolean,boolean,boolean,boolean,boolean,text,integer)'::regprocedure;
  original text := pg_get_functiondef(target);
  previous text := 'or (coalesce(p_allow_crossplay, true) and ug.crossplay_enabled)';
  restricted text := $filter$or (
          coalesce(p_allow_crossplay, true) and ug.crossplay_enabled
          and (
            not exists (select 1 from public.game_play_options meta where meta.game_id = ug.game_id)
            or exists (
              select 1 from public.hb_game_catalog pool
              where pool.id = ug.game_id
                and p_platform_id = any(pool.crossplay_ids)
                and ug.platform_id = any(pool.crossplay_ids)
            )
          )
        )$filter$;
begin
  if position(restricted in original)>0 then return; end if;
  if array_length(string_to_array(original,previous),1) <> 2
     or position('coalesce(privacy.show_games, true)' in original)=0 then
    raise exception 'Unexpected matching function. Review its definition before updating.';
  end if;
  execute replace(original,previous,restricted);
end
$migration$;
