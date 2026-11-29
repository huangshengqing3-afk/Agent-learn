import { Avatar, AvatarFallback, AvatarImage } from "a13n-ui";
import { avatarTint, nameInitials } from "../shared/identity";

/**
 * Show the saved image first, then a supplied portrait or the identity initials.
 */
export function UserAvatar({
  name,
  id,
  url,
  className,
  fallbackImage,
}: {
  name: string;
  id?: string;
  url?: string | null;
  className?: string;
  fallbackImage?: string;
}) {
  return (
    <Avatar className={className}>
      {url && <AvatarImage src={url} alt="" />}
      <AvatarFallback
        className="rounded-[inherit] font-semibold text-[11px]"
        style={fallbackImage ? undefined : avatarTint(id ?? name)}
      >
        {fallbackImage ? (
          <img
            src={fallbackImage}
            alt=""
            draggable={false}
            className="size-full object-cover"
          />
        ) : (
          nameInitials(name) || "?"
        )}
      </AvatarFallback>
    </Avatar>
  );
}
