"use client";
import {
  FaDiscord,
  FaFacebook,
  FaInstagram,
  FaLinkedin,
  FaTelegram,
  FaTiktok,
  FaXTwitter,
  FaYoutube,
} from "react-icons/fa6";
import { useI18n } from "../i18n";

/** Footer order; matches SettingsStore.NETWORKS on the server. */
export const NETWORKS = ["instagram", "telegram", "discord", "youtube", "tiktok", "facebook", "x", "linkedin"];

export const NETWORK_NAMES = {
  instagram: "Instagram",
  telegram: "Telegram",
  discord: "Discord",
  youtube: "YouTube",
  tiktok: "TikTok",
  facebook: "Facebook",
  x: "X",
  linkedin: "LinkedIn",
};

/** Official brand marks (Font Awesome brands via react-icons); they inherit the text colour. */
const ICONS = {
  instagram: FaInstagram,
  telegram: FaTelegram,
  discord: FaDiscord,
  youtube: FaYoutube,
  tiktok: FaTiktok,
  facebook: FaFacebook,
  x: FaXTwitter,
  linkedin: FaLinkedin,
};

export function SocialIcon({ network, size = 18 }) {
  const Icon = ICONS[network];
  return Icon ? <Icon size={size} aria-hidden="true" focusable="false" /> : null;
}

/** A row of small icon links: [{network, url}] from /api/site. */
export function SocialLinks({ socials, size = 18, className = "" }) {
  const { t } = useI18n();
  const items = (socials || []).filter((s) => ICONS[s.network] && s.url);
  if (!items.length) return null;
  return (
    <ul className={`social-links ${className}`} aria-label={t("social.label")}>
      {items.map((s) => (
        <li key={s.network}>
          <a
            href={s.url}
            target="_blank"
            rel="noreferrer noopener"
            aria-label={t("social.on", { network: NETWORK_NAMES[s.network] })}
            title={NETWORK_NAMES[s.network]}
          >
            <SocialIcon network={s.network} size={size} />
          </a>
        </li>
      ))}
    </ul>
  );
}
