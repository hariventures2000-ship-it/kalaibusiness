"use client";

import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { projectCategories, projects, type Project } from "@/lib/mnm/content";
import { Photo } from "./Photo";

const FIRST = 6;
const FILTERS = ["All Projects", ...projectCategories] as const;

/** Lets the browser morph between two states where it supports view transitions. */
function morph(change: () => void) {
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (calm || !("startViewTransition" in document)) return change();
  document.startViewTransition(() => flushSync(change));
}

function Caption({ project }: { project: Project }) {
  return (
    <>
      <span className="mnm-work-title">{project.title}</span>
      <span className="mnm-work-meta">
        {[project.category, project.location, project.year].filter(Boolean).join(", ")}
      </span>
    </>
  );
}

export function ProjectGallery() {
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("All Projects");
  const [selected, setSelected] = useState<Project | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [all, setAll] = useState(false);
  const matching = filter === "All Projects" ? projects : projects.filter((project) => project.category === filter);
  const shown = all ? matching : matching.slice(0, FIRST);

  return (
    <>
      <div className="mnm-filters" role="group" aria-label="Filter projects">
        {FILTERS.map((name) => (
          <button key={name} type="button" aria-pressed={filter === name} onClick={() => morph(() => { setFilter(name); setAll(false); })}>
            {name}
          </button>
        ))}
      </div>
      <div className="mnm-works" data-reveal="">
        {shown.map((project, index) => (
          <button
            key={project.id}
            type="button"
            className="mnm-work"
            style={{ "--i": index, viewTransitionName: selected?.id === project.id ? "none" : `work-${project.id}` } as React.CSSProperties}
            onClick={() =>
              morph(() => {
                setSelected(project);
                dialog.current?.showModal();
              })
            }
          >
            <span className="mnm-work-photo">
              <Photo picture={project.picture} sizes="(max-width: 860px) 50vw, 33vw" />
            </span>
            <Caption project={project} />
          </button>
        ))}
      </div>
      {shown.length < matching.length && (
        <button type="button" className="mnm-btn mnm-btn--line mnm-more" onClick={() => morph(() => setAll(true))}>
          Show {matching.length - shown.length} more
        </button>
      )}
      <dialog ref={dialog} className="mnm-lightbox" aria-label="Project detail" onClose={() => setSelected(null)}>
        <div className="mnm-lightbox-top">
          <button type="button" className="mnm-btn mnm-btn--line" onClick={() => morph(() => dialog.current?.close())}>
            Close
          </button>
        </div>
        {selected && (
          <div className="mnm-lightbox-body" style={{ viewTransitionName: `work-${selected.id}` }}>
            <Photo picture={selected.picture} priority />
            <Caption project={selected} />
          </div>
        )}
      </dialog>
    </>
  );
}
