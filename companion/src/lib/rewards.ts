const frames=["polar-arc","polar-crown","wave-frame","frame-first-steps","frame-synergy","frame-neon-pulse","frame-void-crown",
  "lv-neon","lv-volt","lv-phoenix","lv-dragon"];
const banners=["first-signal","polar-fjord","polar-wolf","wave-banner","banner-collector","banner-night-shift","lv-city","lv-sun","lv-void"];
export const frameClass=(value?:string)=>value&&frames.includes(value)?value:"";
export const bannerClass=(value?:string)=>value&&banners.includes(value)?value:"";
export const levelRewards=[
  {level:5,title:"Néon violet",kind:"Cadre",frame:"lv-neon",banner:""},
  {level:10,title:"Cyber City",kind:"Bannière",frame:"",banner:"lv-city"},
  {level:20,title:"Haute tension",kind:"Cadre animé",frame:"lv-volt",banner:""},
  {level:30,title:"Aurore",kind:"Halo du pseudo",frame:"",banner:""},
  {level:50,title:"Phénix",kind:"Cadre et bannière",frame:"lv-phoenix",banner:"lv-sun"},
  {level:100,title:"Dragon du Néant",kind:"Cadre et bannière",frame:"lv-dragon",banner:"lv-void"},
];
export type PlayerBadge={level:number;praise:number;light:boolean};
