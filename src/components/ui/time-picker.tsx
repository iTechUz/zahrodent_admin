import * as React from "react";
import { Clock } from "lucide-react";

import { cn } from "@/shared/lib/utils";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

export interface TimePickerProps {
  /** `HH:mm` (24h) or empty string. */
  value?: string;
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  /** Minute step of the list (default 5). A value off the step is still shown and selectable. */
  minuteStep?: number;
  /** `HH:mm` — earlier times are disabled (e.g. "now" when the date is today). */
  min?: string;
  className?: string;
  id?: string;
}

const pad = (n: number) => String(n).padStart(2, "0");
const HOURS = Array.from({ length: 24 }, (_, i) => pad(i));

/** 24-hour time picker with a uniform `HH:mm` display; value is an `HH:mm` string. */
const TimePicker = React.forwardRef<HTMLButtonElement, TimePickerProps>(
  ({ value, onChange, placeholder = "Vaqtni tanlang", disabled, minuteStep = 5, min, className, id }, ref) => {
    const [open, setOpen] = React.useState(false);
    const match = /^(\d{2}):(\d{2})/.exec(value ?? "");
    const hour = match?.[1];
    const minute = match?.[2];

    const minutes = React.useMemo(() => {
      const list = Array.from({ length: Math.ceil(60 / minuteStep) }, (_, i) => pad(i * minuteStep)).filter((m) => Number(m) < 60);
      if (minute && !list.includes(minute)) list.push(minute);
      return list.sort();
    }, [minuteStep, minute]);

    const minMatch = /^(\d{2}):(\d{2})/.exec(min ?? "");
    const minTotal = minMatch ? Number(minMatch[1]) * 60 + Number(minMatch[2]) : -1;
    const isMinuteDisabled = (h: string, m: string) => Number(h) * 60 + Number(m) < minTotal;
    // an hour is selectable only if at least one of its step minutes is still >= min
    const isHourDisabled = (h: string) => minTotal >= 0 && Number(h) * 60 + 60 - minuteStep < minTotal;

    const pick = (h: string, m: string) => onChange(`${h}:${m}`);
    /** Picking an hour keeps the minute, but snaps it forward when that would land before `min`. */
    const pickHour = (h: string) => {
      const keep = minute ?? "00";
      if (!isMinuteDisabled(h, keep)) return pick(h, keep);
      const first = minutes.find((m) => !isMinuteDisabled(h, m));
      if (first) pick(h, first);
    };
    const colRef = (active: boolean) => (el: HTMLButtonElement | null) => {
      if (active && el) el.scrollIntoView({ block: "center" });
    };

    const column = (
      items: string[],
      current: string | undefined,
      onPick: (v: string) => void,
      label: string,
      isDisabled: (v: string) => boolean = () => false,
    ) => (
      <div className="flex max-h-56 w-14 flex-col gap-0.5 overflow-y-auto p-1" role="listbox" aria-label={label}>
        {items.map((v) => (
          <button
            key={v}
            ref={colRef(v === current)}
            type="button"
            role="option"
            aria-selected={v === current}
            disabled={isDisabled(v)}
            onClick={() => onPick(v)}
            className={cn(
              "rounded-md px-2 py-1.5 text-sm hover:bg-accent disabled:pointer-events-none disabled:opacity-40",
              v === current && "bg-primary text-primary-foreground hover:bg-primary",
            )}
          >
            {v}
          </button>
        ))}
      </div>
    );

    return (
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            ref={ref}
            id={id}
            type="button"
            variant="outline"
            disabled={disabled}
            className={cn("h-10 w-full justify-start px-3 text-left font-normal", !match && "text-muted-foreground", className)}
          >
            <Clock className="mr-2 h-4 w-4 shrink-0 opacity-60" />
            <span className="truncate">{match ? `${hour}:${minute}` : placeholder}</span>
          </Button>
        </PopoverTrigger>
        <PopoverContent className="flex w-auto divide-x p-0" align="start">
          {column(HOURS, hour, pickHour, "Soat", isHourDisabled)}
          {column(
            minutes,
            minute,
            (m) => { pick(hour ?? "09", m); setOpen(false); },
            "Daqiqa",
            (m) => isMinuteDisabled(hour ?? "09", m),
          )}
        </PopoverContent>
      </Popover>
    );
  },
);
TimePicker.displayName = "TimePicker";

export { TimePicker };
