"use client";

import { FaGem, FaTshirt, FaGift, FaBookOpen, FaPaintBrush, FaUtensils, FaCoffee, FaBirthdayCake, FaPizzaSlice, FaCookie, FaGlassCheers, FaSpa, FaHome, FaMusic, FaCamera, FaLaptop, FaDumbbell, FaLeaf, FaShoppingBag, FaStar, FaShapes, FaMagic } from "react-icons/fa";
import { GiBalloons, GiRose } from "react-icons/gi";
import type { IconType } from "react-icons";

const icons: Record<string, IconType> = {
  diamond: FaGem, shirt: FaTshirt, gift: FaGift, balloons: GiBalloons,
  book: FaBookOpen, craft: FaPaintBrush, food: FaUtensils, coffee: FaCoffee,
  cake: FaBirthdayCake, pizza: FaPizzaSlice, cookie: FaCookie, drink: FaGlassCheers,
  flowers: GiRose, beauty: FaSpa, home: FaHome, decor: FaMagic, music: FaMusic,
  camera: FaCamera, tech: FaLaptop, fitness: FaDumbbell, leaf: FaLeaf,
  bag: FaShoppingBag, star: FaStar, generic: FaShapes
};

export function CategoryIcon({ kind }: { kind: string }) {
  const Icon = icons[kind] ?? FaShapes;
  return <Icon aria-hidden="true"/>;
}
