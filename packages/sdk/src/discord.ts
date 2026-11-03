/**
 * Turns discord.js objects into capture context, without depending on
 * discord.js: anything with the same shape works.
 *
 *   faultline.capture(err, interactionContext(interaction));
 *   faultline.capture(err, messageContext(message, "ban"));
 */
import type { CaptureContext } from "./types";

interface Named {
  id: string;
  name?: string | null;
}

interface UserLike {
  id: string;
  username?: string;
  tag?: string;
}

export interface InteractionLike {
  id?: string;
  guildId?: string | null;
  channelId?: string | null;
  user?: UserLike;
  guild?: Named | null;
  commandName?: string;
  customId?: string;
  options?: { getSubcommand?: (required?: boolean) => string | null };
  isChatInputCommand?: () => boolean;
}

export interface MessageLike {
  id?: string;
  guildId?: string | null;
  channelId?: string | null;
  author?: UserLike;
  guild?: Named | null;
  content?: string;
}

function user(u: UserLike | undefined): CaptureContext["user"] | undefined {
  if (!u) return undefined;
  const name = u.tag ?? u.username;
  return name ? { id: u.id, name } : { id: u.id };
}

export function interactionContext(i: InteractionLike, extra?: CaptureContext): CaptureContext {
  let command = i.commandName;
  if (command && i.isChatInputCommand?.()) {
    const sub = i.options?.getSubcommand?.(false);
    if (sub) command = `${command} ${sub}`;
  }
  const ctx: CaptureContext = {
    ...extra,
    tags: {
      guild: i.guildId ?? "dm",
      channel: i.channelId ?? undefined,
      command: command ?? undefined,
      component: command ? undefined : i.customId?.split(":")[0],
      kind: command ? "slash" : "component",
      ...extra?.tags,
    },
    extra: { guildName: i.guild?.name, interactionId: i.id, customId: i.customId, ...extra?.extra },
  };
  const u = user(i.user);
  if (u) ctx.user = u;
  return ctx;
}

export function messageContext(
  m: MessageLike,
  command?: string,
  extra?: CaptureContext,
): CaptureContext {
  const ctx: CaptureContext = {
    ...extra,
    tags: {
      guild: m.guildId ?? "dm",
      channel: m.channelId ?? undefined,
      command,
      kind: command ? "prefix" : "event",
      ...extra?.tags,
    },
    extra: {
      guildName: m.guild?.name,
      messageId: m.id,
      content: m.content?.slice(0, 300),
      ...extra?.extra,
    },
  };
  const u = user(m.author);
  if (u) ctx.user = u;
  return ctx;
}
