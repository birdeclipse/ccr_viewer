/**
 * CCR driving-path dump, version 1: the driving path of ONE net.
 * INTEGRATION.md ("Dump format") holds the dumping rules and a worked example.
 */
export interface Ccr {
  version: 1;
  /** Key of the driven net. */
  net: string;
  /** Every net referred to below, by any unique short key. */
  nets: Record<string, Net>;
  devices: Record<string, Device>;
  /** One entry per terminating supply or other constant net. */
  drivers: Driver[];
}

export type Logic = "0" | "1" | "X" | "Z";

export interface Net {
  /** Full hierarchical name. */
  path: string;
  logic?: Logic;
  /** Volts. */
  v?: number;
}

export interface Device {
  /** Full hierarchical name. */
  path: string;
  type: "pmos" | "nmos";
  /** Net keys. Drain and source may be swapped. */
  d: string;
  g: string;
  s: string;
  /** Overrides the on/off state derived from the gate logic value. */
  on?: boolean;
}

/** `s` = series, ordered from the driven net toward the supply. `p` = parallel, any order. */
export type Tree = string | { s: Tree[] } | { p: Tree[] };

export interface Driver {
  /** "up" drives the net to logic 1 and is drawn on top, "down" to logic 0 and below. */
  pull: "up" | "down";
  /** Channel network from the driven net to the net this driver ends on. */
  tree: Tree;
}

/** Drawn device symbols above which the viewer refuses a dump. */
export const MAX_DEVICES = 50;

/** An explicit `on` wins; otherwise the gate logic decides (nmos gate "0", pmos gate "1"). */
export const isOff = (device: Device, gate: Logic | undefined) =>
  device.on === false || (device.on == null && gate === (device.type === "nmos" ? "0" : "1"));
