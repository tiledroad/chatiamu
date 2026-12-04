import { Suspense } from "react";
import type { ReactElement } from "react";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Switch } from "@/components/ui/switch";
import { loadAnonymousBrowsing, saveAnonymousBrowsing } from "@/lib/profile-visitors.functions";

type SettingProps = { userId: string };

function BrowsingPreference({ userId }: SettingProps): ReactElement {
  const loadPreference = useServerFn(loadAnonymousBrowsing);
  const savePreference = useServerFn(saveAnonymousBrowsing);
  const queryClient = useQueryClient();
  const queryKey = ["anonymous-browsing", userId];
  const { data: enabled } = useSuspenseQuery({ queryKey, queryFn: () => loadPreference() });
  const mutation = useMutation({
    mutationFn: (value: boolean) => savePreference({ data: { enabled: value } }),
    onSuccess: (value) => { queryClient.setQueryData(queryKey, value); },
  });
  return <div>
    <div className="member-profile-visibility">
      <div><strong>Anonymous browsing</strong><span>Keep your identity private on future profile visits.</span></div>
      <Switch checked={enabled} disabled={mutation.isPending} aria-label="Anonymous browsing"
        onCheckedChange={(value) => { mutation.mutate(value); }} />
    </div>
    {mutation.isError ? <p role="alert" className="visitor-status">Your preference couldn’t be saved. Try again.</p> : null}
  </div>;
}

export function AnonymousBrowsingSetting({ userId }: SettingProps): ReactElement {
  return <Suspense fallback={<div className="member-profile-visibility" role="status">Loading browsing preference…</div>}>
    <BrowsingPreference userId={userId} />
  </Suspense>;
}