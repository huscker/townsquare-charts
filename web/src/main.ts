import { library } from "@fortawesome/fontawesome-svg-core";
import { faDiscord, faGithub } from "@fortawesome/free-brands-svg-icons";
import {
  faAddressCard,
  faArrowRotateLeft,
  faBookOpen,
  faChair,
  faCheckToSlot,
  faCircleMinus,
  faCirclePlus,
  faCircleXmark,
  faClipboard,
  faCloudMoon,
  faCopy,
  faDice,
  faDragon,
  faFileArrowUp,
  faFileCode,
  faGear,
  faHeartPulse,
  faImage,
  faLink,
  faMagnifyingGlassMinus,
  faMagnifyingGlassPlus,
  faMasksTheater,
  faPeopleArrows,
  faQuestion,
  faRightLeft,
  faRotateRight,
  faShuffle,
  faSquare,
  faSquareCheck,
  faTowerBroadcast,
  faTrashCan,
  faTriangleExclamation,
  faUser,
  faUserGroup,
  faUserPen,
  faUsers,
  faVenusMars,
  faVolumeHigh,
  faVolumeXmark,
  faWindowMaximize,
  faWindowMinimize,
} from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/vue-fontawesome";
import { createPinia } from "pinia";
import { createApp } from "vue";
import App from "./App.vue";
import { i18n } from "./i18n/index.ts";
import { playerId } from "./trpc.ts";

library.add(
  faAddressCard,
  faArrowRotateLeft,
  faBookOpen,
  faChair,
  faCheckToSlot,
  faCircleMinus,
  faCirclePlus,
  faCircleXmark,
  faClipboard,
  faCloudMoon,
  faCopy,
  faDice,
  faDiscord,
  faDragon,
  faFileArrowUp,
  faFileCode,
  faGear,
  faGithub,
  faHeartPulse,
  faImage,
  faLink,
  faMagnifyingGlassMinus,
  faMagnifyingGlassPlus,
  faMasksTheater,
  faPeopleArrows,
  faQuestion,
  faRightLeft,
  faRotateRight,
  faShuffle,
  faSquare,
  faSquareCheck,
  faTowerBroadcast,
  faTrashCan,
  faTriangleExclamation,
  faUser,
  faUserGroup,
  faUserPen,
  faUsers,
  faVenusMars,
  faVolumeHigh,
  faVolumeXmark,
  faWindowMaximize,
  faWindowMinimize,
);

const storyteller = new URLSearchParams(location.search).get("storyteller");
if (storyteller) {
  playerId.value = storyteller;
  location.replace(location.pathname + location.hash);
} else {
  createApp(App)
    .use(createPinia())
    .use(i18n)
    .component("font-awesome-icon", FontAwesomeIcon)
    .mount("body");
}
