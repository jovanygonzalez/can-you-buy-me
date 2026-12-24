import { buttonVariants } from "@/components/ui/button";
import { useSession } from "@/lib/use-session";
import { cn } from "@/lib/utils";

/** Invita a crear la cuenta; a quien ya entró lo lleva a la subasta. */
export default function StartLink() {
  const signedIn = useSession() === "in";
  return (
    <a
      href={signedIn ? "/drops" : "/login"}
      className={cn(
        buttonVariants({ variant: "outline", size: "xl" }),
        "self-start border-transparent px-7 text-lg text-cybm-ink focus-visible:ring-cybm-primary-ink",
      )}
    >
      {signedIn ? "Ver la subasta" : "Crear mi cuenta"}
    </a>
  );
}
