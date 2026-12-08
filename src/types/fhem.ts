export type ServerConfig = {
  name: string;
  url: string;
  username: string;
  password: string;
};

// A stored, selectable server connection. The `id` never changes once
// created, even when name/url/username/password are edited.
export type ServerProfile = ServerConfig & { id: string };

export type PlotMode = 'original' | 'modern';

export type Reading = {
  name: string;
  value: string;
  unit?: string;
  status?: 'active' | 'inactive';
};

export type Device = {
  name: string;
  type?: string;
  alias?: string;
  group?: string;
  sortBy?: string;
  state?: string;
  possibleSets?: string;
  setList?: string;
  svg?: { logDevice?: string; gplotFile?: string; logFile?: string };
  readings: Reading[];
};

export type SvgPlot = {
  deviceName: string;
  title: string;
  group?: string;
  url?: string;
  error?: string;
};

export type SvgPlotDiscovery = { plots: SvgPlot[]; warning?: string };
export type SvgGraphic = { xml: string; width: number; height: number };

export type Room = {
  id: string;
  name: string;
  icon: 'print' | 'energy' | 'garage' | 'heat' | 'logic' | 'solar' | 'system' | 'water' | 'weather';
  devices: Device[];
};

// jsonlist2 output. Optional fields vary by FHEM module and device.
export type FhemJsonReading = { Value: string | number | boolean | null; Time?: string };
export type FhemJsonDevice = {
  Name: string;
  PossibleSets?: string;
  Internals: { TYPE: string; STATE?: string; NAME?: string; LOGDEVICE?: string; GPLOTFILE?: string; LOGFILE?: string };
  Attributes?: { room?: string; alias?: string; group?: string; sortby?: string; setList?: string };
  Readings?: Record<string, FhemJsonReading>;
};
export type FhemJsonList = {
  Results: FhemJsonDevice[];
  totalResultsReturned: number;
  Arg?: string;
};
