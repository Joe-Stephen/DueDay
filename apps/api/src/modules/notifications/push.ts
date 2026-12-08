export interface PushMessage {
  to: string;
  title: string;
  body: string;
  data?: Record<string, string>;
}

export interface PushSendResult {
  deliveredCount: number;
  invalidTokens: string[];
}

export interface PushSender {
  sendBatch(messages: PushMessage[]): Promise<PushSendResult>;
}

interface ExpoPushTicket {
  status: "ok" | "error";
  details?: {
    error?: string;
  };
}

interface ExpoPushResponse {
  data?: ExpoPushTicket[];
}

export class ExpoPushSender implements PushSender {
  private readonly accessToken?: string;

  public constructor(accessToken?: string) {
    this.accessToken = accessToken;
  }

  public async sendBatch(messages: PushMessage[]): Promise<PushSendResult> {
    if (messages.length === 0) {
      return { deliveredCount: 0, invalidTokens: [] };
    }

    const invalidTokens: string[] = [];
    let deliveredCount = 0;

    // Expo Push API accepts up to 100 messages per HTTP request.
    for (let offset = 0; offset < messages.length; offset += 100) {
      const chunk = messages.slice(offset, offset + 100);
      const headers: Record<string, string> = {
        "content-type": "application/json",
        accept: "application/json",
      };
      if (this.accessToken) {
        headers.authorization = `Bearer ${this.accessToken}`;
      }

      const response = await fetch("https://exp.host/--/api/v2/push/send", {
        method: "POST",
        headers,
        body: JSON.stringify(
          chunk.map((msg) => ({
            to: msg.to,
            sound: "default",
            title: msg.title,
            body: msg.body,
            data: msg.data,
          })),
        ),
      });

      if (!response.ok) {
        throw new Error(`Expo push API failed with status ${response.status}`);
      }

      const json = (await response.json()) as ExpoPushResponse;
      const tickets = json.data ?? [];

      for (let i = 0; i < chunk.length; i += 1) {
        const ticket = tickets[i];
        const message = chunk[i];
        if (!message || !ticket) {
          continue;
        }
        if (ticket.status === "ok") {
          deliveredCount += 1;
        } else if (ticket.details?.error === "DeviceNotRegistered") {
          invalidTokens.push(message.to);
        }
      }
    }

    return { deliveredCount, invalidTokens };
  }
}
