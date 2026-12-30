export const SQUARE = "площадь";

export type Message = {
  id: number;
  from: string;
  members: string[];
  text: string;
};

export const roomOf = ({ members }: Message) =>
  members.length ? members.join(", ") : SQUARE;

export function createChat(onMessage: (message: Message) => void) {
  const messages: Message[] = [];
  const seen = new Map<string, number>();
  return {
    send(from: string, to: string[], text: string) {
      const members = to.length ? [...new Set([from, ...to])].sort() : [];
      const message = { id: messages.length + 1, from, members, text };
      messages.push(message);
      onMessage(message);
    },
    unread(name: string) {
      const fresh = messages.filter(
        (message) =>
          message.id > (seen.get(name) ?? 0) &&
          message.from !== name &&
          (!message.members.length || message.members.includes(name)),
      );
      seen.set(name, messages.length);
      return fresh;
    },
  };
}
