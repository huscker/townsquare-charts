import { library } from "@fortawesome/fontawesome-svg-core";
import { faDiscord, faGithub } from "@fortawesome/free-brands-svg-icons";
import {
  faAddressCard,
  faArrowRotateLeft,
  faBell,
  faBookOpen,
  faChair,
  faCheck,
  faCheckToSlot,
  faCircleMinus,
  faCirclePlus,
  faCircleXmark,
  faClipboard,
  faClockRotateLeft,
  faCloudMoon,
  faCopy,
  faDice,
  faDragon,
  faEnvelope,
  faEnvelopeOpen,
  faEye,
  faFileArrowUp,
  faFileCode,
  faGear,
  faHand,
  faHandPointer,
  faHandPointRight,
  faHeartPulse,
  faHourglassHalf,
  faImage,
  faLink,
  faMagnifyingGlassMinus,
  faMagnifyingGlassPlus,
  faMasksTheater,
  faMoon,
  faPeopleArrows,
  faQuestion,
  faRightLeft,
  faRotateRight,
  faShuffle,
  faSkull,
  faSquare,
  faSquareCheck,
  faSun,
  faTowerBroadcast,
  faTrashCan,
  faTriangleExclamation,
  faTrophy,
  faUser,
  faUserGroup,
  faUserPen,
  faUsers,
  faVenusMars,
  faVolumeHigh,
  faVolumeXmark,
  faWindowMaximize,
  faWindowMinimize,
  faXmark,
} from "@fortawesome/free-solid-svg-icons";
import {
  FontAwesomeIcon,
  type FontAwesomeIconProps,
} from "@fortawesome/vue-fontawesome";
import { createPinia } from "pinia";
import { createApp, type FunctionalComponent, h } from "vue";
import App from "./App.vue";
import { i18n } from "./i18n/index.ts";
import { playerId } from "./trpc.ts";

library.add(
  faAddressCard,
  faArrowRotateLeft,
  faBell,
  faBookOpen,
  faChair,
  faCheck,
  faCheckToSlot,
  faCircleMinus,
  faCirclePlus,
  faCircleXmark,
  faClipboard,
  faClockRotateLeft,
  faCloudMoon,
  faCopy,
  faDice,
  faDiscord,
  faDragon,
  faEnvelope,
  faEnvelopeOpen,
  faEye,
  faFileArrowUp,
  faFileCode,
  faGear,
  faGithub,
  faHand,
  faHandPointer,
  faHandPointRight,
  faHeartPulse,
  faHourglassHalf,
  faImage,
  faLink,
  faMagnifyingGlassMinus,
  faMagnifyingGlassPlus,
  faMasksTheater,
  faMoon,
  faPeopleArrows,
  faQuestion,
  faRightLeft,
  faRotateRight,
  faShuffle,
  faSkull,
  faSquare,
  faSquareCheck,
  faSun,
  faTowerBroadcast,
  faTrashCan,
  faTriangleExclamation,
  faTrophy,
  faUser,
  faUserGroup,
  faUserPen,
  faUsers,
  faVenusMars,
  faVolumeHigh,
  faVolumeXmark,
  faWindowMaximize,
  faWindowMinimize,
  faXmark,
);

const Icon: FunctionalComponent<
  Pick<FontAwesomeIconProps, "icon" | "title">
> = ({ icon, title }, { attrs }) =>
  h(FontAwesomeIcon, {
    ...attrs,
    icon,
    ...(title && { "aria-label": title, "aria-hidden": "false" }),
  });
Icon.props = ["icon", "title"];

const storyteller = new URLSearchParams(location.search).get("storyteller");
if (storyteller) {
  playerId.value = storyteller;
  location.replace(location.pathname + location.hash);
} else {
  createApp(App)
    .use(createPinia())
    .use(i18n)
    .component("font-awesome-icon", Icon)
    .mount("body");
}
