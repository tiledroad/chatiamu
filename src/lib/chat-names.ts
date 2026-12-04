export type ChatContactName = {
  customName: string | null;
  member: { display_name: string; username: string };
};

export function chatContactName(contact: ChatContactName): string {
  return contact.customName ?? contact.member.display_name;
}

export function matchesChatName(contact: ChatContactName, search: string): boolean {
  const query = search.trim().toLocaleLowerCase();
  return [contact.customName ?? "", contact.member.display_name, contact.member.username]
    .some((name) => name.toLocaleLowerCase().includes(query));
}