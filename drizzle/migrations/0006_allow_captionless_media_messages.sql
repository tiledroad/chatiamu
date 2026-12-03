ALTER TABLE public.chat_messages DROP CONSTRAINT chat_messages_body_check;
ALTER TABLE public.chat_messages
  ADD CONSTRAINT chat_messages_body_check
  CHECK (
    char_length(btrim(body)) <= 4000
    AND (message_type <> 'text' OR char_length(btrim(body)) >= 1)
  );