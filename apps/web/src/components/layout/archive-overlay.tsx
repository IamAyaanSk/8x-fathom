import { Badge } from "@repo/ui-web/components/badge";
import { Button } from "@repo/ui-web/components/button";
import { ExternalLink, Play, Video, X } from "lucide-react";
import { useState } from "react";

function ArchiveOverlay() {
  const [isOpen, setIsOpen] = useState(true);

  return (
    <>
      {isOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="archive-dialog-title"
          className="bg-background/80 fixed inset-0 z-50 flex items-center justify-center overflow-y-auto p-4 backdrop-blur-md sm:p-6"
        >
          <div className="border-border bg-card text-card-foreground relative my-auto flex w-full max-w-2xl flex-col gap-4 rounded-2xl border p-5 shadow-2xl sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div className="flex flex-col gap-1.5">
                <h2
                  id="archive-dialog-title"
                  className="text-foreground text-xl font-bold tracking-tight sm:text-2xl"
                >
                  This app is no longer live 🍂
                </h2>
              </div>
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() => setIsOpen(false)}
                aria-label="Dismiss notice"
                className="text-muted-foreground hover:text-foreground"
              >
                <X className="size-4" />
              </Button>
            </div>

            <p className="text-muted-foreground text-sm leading-relaxed">
              To save server costs, the active backend services and meeting bots
              are currently offline. You can watch the full walkthrough and demo
              below to see how the app works in action!
            </p>

            <div className="border-border relative aspect-video w-full overflow-hidden rounded-xl border bg-black shadow-inner">
              <iframe
                width="560"
                height="315"
                src="https://www.youtube.com/embed/7LFHFsIpDkQ?si=GHMc6L8_s2pCyAtM"
                title="YouTube video player"
                className="absolute inset-0 h-full w-full border-0"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                referrerPolicy="strict-origin-when-cross-origin"
                allowFullScreen
              />
            </div>

            <div className="border-border flex items-center justify-between gap-3 border-t pt-4">
              <a
                href="https://www.youtube.com/watch?v=7LFHFsIpDkQ"
                target="_blank"
                rel="noopener noreferrer"
                className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 text-xs transition-colors"
              >
                Watch directly on YouTube
                <ExternalLink className="size-3" />
              </a>
            </div>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          className="border-border bg-card/95 text-foreground hover:bg-muted focus-visible:ring-ring fixed right-5 bottom-5 z-40 flex items-center gap-2 rounded-full border px-4 py-2.5 text-xs font-medium shadow-lg backdrop-blur-sm transition-all focus-visible:ring-2 focus-visible:outline-none sm:text-sm"
        >
          <Play className="text-primary size-4 fill-current" />
          <span>Watch Demo Video</span>
        </button>
      )}
    </>
  );
}

export { ArchiveOverlay };
