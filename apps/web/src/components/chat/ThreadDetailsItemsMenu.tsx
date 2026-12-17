import { Fragment } from "react";
import { T, useGT, useMessages } from "gt-react";
import {
  getClientSettings,
  updateClientSettings,
  useClientSettings,
} from "../../hooks/useSettings";
import {
  MenuCheckboxItem,
  MenuGroup,
  MenuGroupLabel,
  MenuItem,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
} from "../ui/menu";
import {
  isDefaultStatusBar,
  isShortStatusItem,
  resolveThreadDetailsVisibility,
  RESET_THREAD_DETAILS_ITEMS,
  setShortStatusItem,
  setThreadDetailsItem,
  THREAD_DETAILS_ITEMS,
} from "./threadDetailsItems";

export function ThreadDetailsItemsMenuItems() {
  const visibility = useClientSettings(resolveThreadDetailsVisibility);
  const short = useClientSettings((settings) => settings.threadDetailsShort);
  const isDefault = useClientSettings(isDefaultStatusBar);
  const m = useMessages();
  const gt = useGT();
  const forms = [
    ["short", gt`Short`],
    ["full", gt`Full`],
  ] as const;
  return (
    <>
      <MenuGroup>
        <MenuGroupLabel>
          <T>Show in status bar</T>
        </MenuGroupLabel>
        <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-y-0.5">
          {THREAD_DETAILS_ITEMS.map((item) => {
            const name = m(item.label);
            const form = isShortStatusItem(short, item.id) ? "short" : "full";
            return (
              <Fragment key={item.id}>
                <MenuCheckboxItem
                  checked={visibility[item.id]}
                  closeOnClick={false}
                  onCheckedChange={(checked) =>
                    updateClientSettings({
                      threadDetailsItems: setThreadDetailsItem(getClientSettings(), item, checked),
                    })
                  }
                >
                  {name}
                </MenuCheckboxItem>
                <MenuRadioGroup
                  aria-label={gt`Show ${{ item: name }} as`}
                  value={form}
                  onValueChange={(value) =>
                    updateClientSettings({
                      threadDetailsShort: setShortStatusItem(
                        getClientSettings().threadDetailsShort,
                        item.id,
                        value === "short",
                      ),
                    })
                  }
                >
                  <div className="flex h-full items-center gap-0.5">
                    {forms.map(([value, label]) => (
                      <MenuRadioItem key={value} value={value} closeOnClick={false}>
                        <span
                          className={
                            form === value ? "text-xs font-medium" : "text-xs text-muted-foreground"
                          }
                        >
                          {label}
                        </span>
                      </MenuRadioItem>
                    ))}
                  </div>
                </MenuRadioGroup>
              </Fragment>
            );
          })}
        </div>
      </MenuGroup>
      <MenuSeparator />
      <MenuItem
        disabled={isDefault}
        onClick={() => updateClientSettings(RESET_THREAD_DETAILS_ITEMS)}
      >
        <T>Reset to default</T>
      </MenuItem>
    </>
  );
}
