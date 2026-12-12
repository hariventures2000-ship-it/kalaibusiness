import { BadgeCheck, Handshake, HeartHandshake, Layers, TrendingUp, UserRoundCheck, type LucideIcon } from "lucide-react";

export interface Feature {
  icon: LucideIcon;
  title: string;
  text: string;
}

export const features: Feature[] = [
  { icon: BadgeCheck, title: "Quality Commitment", text: "We focus on maintaining quality and delivering dependable services." },
  { icon: UserRoundCheck, title: "Customer Satisfaction", text: "Customer expectations and satisfaction remain central to our approach." },
  { icon: Layers, title: "Multiple Business Solutions", text: "Three business divisions under one trusted agency." },
  { icon: Handshake, title: "Reliability and Trust", text: "We aim to establish long-term relationships through honest and dependable service." },
  { icon: HeartHandshake, title: "Dedicated Service", text: "We value every customer and work towards providing a positive experience." },
  { icon: TrendingUp, title: "Continuous Growth", text: "We continuously strive to improve and grow across our business sectors." },
];
