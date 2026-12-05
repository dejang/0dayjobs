import { cx } from "pane-ui/cx";
import { Button } from "pane-ui/atoms/button";
import { Icon } from "pane-ui/atoms/icon";
import { type ReactElement } from "react";
import { useState } from "react";
import {
  DatePostedMapping,
  normalizeSkill,
  normalizeSkills,
  useDatePosted,
  useIsSearching,
  useRemote,
  useSearchPlace,
  useSearchQuery,
  useSkills,
} from "./state";
import { MenuButton } from "pane-ui/organisms/menu";

function pill(on: boolean) {
  return cx(
    "rounded-full! px-3.5!",
    on &&
      "bg-accent-soft! text-accent-text! shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--color-accent-text)_35%,transparent)]!",
  );
}

export function SearchBar() {
  const [isSearching, setIsSearching] = useIsSearching();
  return (
    <form
      role="search"
      onSubmit={(ev) => {
        ev.preventDefault();
        setIsSearching(true);
      }}
      className="flex-none flex flex-col gap-2 w-full"
    >
      <div role="group" className="flex items-center h-14 p-1.5 rounded-md border border-border-control bg-surface-content transition-[border-color,box-shadow] focus-within:border-accent-text focus-within:shadow-(--elevation-focus) motion-reduce:transition-none max-narrow:flex-col max-narrow:items-stretch max-narrow:gap-2 max-narrow:h-auto max-narrow:p-0 max-narrow:border-0 max-narrow:bg-transparent max-narrow:focus-within:shadow-none">
        <SearchQueryField />
        <SearchPlaceField />

        <Button
          variant="primary"
          size="lg"
          type="submit"
          className="flex-none h-full! px-6! rounded-[calc(var(--radius-md)_-_0.25rem)]! type-display-cta! max-narrow:h-13! max-narrow:rounded-md!"
          disabled={isSearching}
        >
          Find a job
        </Button>
      </div>
      <fieldset className="flex flex-wrap items-center gap-3">
        <SkillsField />
        <DatePostedDropdown />
        <RemoteCheck />
      </fieldset>
    </form>
  );
}

function SearchQueryField(): ReactElement {
  const [searchQuery, setSearchQuery] = useSearchQuery();

  return (
    <label
      htmlFor="job-title"
      className="flex-1 basis-0 flex items-center gap-3 min-w-0 h-full px-3 cursor-text [&+&]:border-l [&+&]:border-separator max-narrow:flex-none max-narrow:h-13 max-narrow:px-4 max-narrow:rounded-md max-narrow:border max-narrow:border-border-control max-narrow:bg-surface-content max-narrow:[&+&]:border-border-control max-narrow:focus-within:border-accent-text max-narrow:focus-within:shadow-(--elevation-focus)"
    >
      <Icon
        name="search"
        size={18}
        className="flex-none text-label-secondary"
      />
      <span className="sr-only">Job title</span>
      <input
        value={searchQuery}
        type="text"
        placeholder="Job title"
        autoComplete="off"
        className="flex-1 min-w-0 h-full p-0 border-0 outline-none bg-transparent text-label caret-accent-text type-display-band placeholder:text-label-secondary placeholder:opacity-100 placeholder:overflow-ellipsis"
        onChange={(ev) => {
          setSearchQuery(ev.currentTarget.value);
        }}
      />
    </label>
  );
}

function SearchPlaceField(): ReactElement {
  const [place, setPlace] = useSearchPlace();

  return (
    <label
      htmlFor="job-place"
      className="flex-1 basis-0 flex items-center gap-3 min-w-0 h-full px-3 cursor-text [&+&]:border-l [&+&]:border-separator max-narrow:flex-none max-narrow:h-13 max-narrow:px-4 max-narrow:rounded-md max-narrow:border max-narrow:border-border-control max-narrow:bg-surface-content max-narrow:[&+&]:border-border-control max-narrow:focus-within:border-accent-text max-narrow:focus-within:shadow-(--elevation-focus)"
    >
      <Icon
        name="map-pin"
        size={18}
        className="flex-none text-label-secondary"
      />
      <span className="sr-only">Where</span>
      <input
        value={place}
        type="text"
        placeholder="City, state or country"
        autoComplete="off"
        className="flex-1 min-w-0 h-full p-0 border-0 outline-none bg-transparent text-label caret-accent-text type-display-band placeholder:text-label-secondary placeholder:opacity-100 placeholder:overflow-ellipsis"
        onChange={(ev) => {
          setPlace(ev.currentTarget.value);
        }}
      />
    </label>
  );
}

function SkillsField(): ReactElement {
  const [skills, setSkills] = useSkills();
  const [draft, setDraft] = useState("");

  const addDraft = () => {
    const skill = normalizeSkill(draft);
    if (!skill) return;
    if (!skills.some((existing) => existing.toLowerCase() === skill.toLowerCase())) {
      setSkills(normalizeSkills([...skills, skill]));
    }
    setDraft("");
  };

  const removeSkill = (skill: string) => {
    setSkills(skills.filter((existing) => existing !== skill));
  };

  return (
    <div
      role="group"
      aria-label="Skills"
      className="flex flex-1 basis-0 min-w-0 flex-wrap items-center gap-1.5 rounded-lg border border-border-control bg-surface-content px-2.5 py-1.5 transition-[border-color,box-shadow] focus-within:border-accent-text focus-within:shadow-(--elevation-focus) motion-reduce:transition-none max-narrow:basis-full"
    >
      {skills.map((skill) => (
        <button
          key={skill}
          type="button"
          onClick={() => removeSkill(skill)}
          aria-label={`Remove ${skill}`}
          title={`Remove ${skill}`}
          className="inline-flex h-7 items-center gap-1 rounded-full bg-accent-soft px-2.5 font-medium text-accent-text type-callout whitespace-nowrap focus-visible:outline-none focus-visible:shadow-(--elevation-focus) hover:opacity-90 transition-opacity motion-reduce:transition-none"
        >
          {skill}
          <Icon name="close" size={12} className="-mr-1" />
        </button>
      ))}
      <input
        value={draft}
        type="text"
        placeholder={skills.length === 0 ? "Add a skill, press Enter" : "Add skill"}
        autoComplete="off"
        aria-label="Add a skill"
        className="h-7 min-w-20 flex-1 border-0 bg-transparent p-0 outline-none text-label type-callout placeholder:text-label-secondary"
        onChange={(ev) => setDraft(ev.currentTarget.value)}
        onKeyDown={(ev) => {
          if ((ev.key === "Enter" || ev.key === ",") && draft.trim()) {
            ev.preventDefault();
            addDraft();
          } else if (ev.key === "Backspace" && draft === "" && skills.length > 0) {
            setSkills(skills.slice(0, -1));
          }
        }}
      />
    </div>
  );
}

function DatePostedDropdown(): ReactElement {
  const [datePosted, setDatePosted] = useDatePosted();

  return (
    <MenuButton
      className={pill(datePosted > 0)}
      items={Array.from(DatePostedMapping, ([hours, label]) => ({
        label,
        checked: hours === datePosted,
        onSelect: () => setDatePosted(hours),
      }))}
    >
      {"Posted: " + (DatePostedMapping.get(datePosted) ?? "Any")}
    </MenuButton>
  );
}

function RemoteCheck(): ReactElement {
  const [remote, setRemote] = useRemote();

  return (
    <Button className={pill(remote)} aria-pressed={remote} onClick={() => setRemote(!remote)}>
      Remote
    </Button>
  );
}
