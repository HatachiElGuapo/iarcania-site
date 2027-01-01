"use client";

import { Button } from "@/components/ui";
import { useToast } from "@/components/ui/toast";
import { shareLink } from "@/lib/manillas/share";

export function Compartir({ link, name, visible }: { link: string; name: string; visible: boolean }) {
  const { show } = useToast();
  return (
    <Button
      type="button"
      size="sm"
      variant="secondary"
      aria-label={`Compartir ${name}`}
      onClick={async () => {
        const copied = await shareLink(link, name);
        if (!visible) show({ message: "Ojo: los clientes solo lo verán cuando esté publicado y tu tienda abierta." });
        else if (copied) show({ message: "Enlace copiado." });
      }}
    >
      Compartir
    </Button>
  );
}
