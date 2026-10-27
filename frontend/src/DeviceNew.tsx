import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { listAreas } from './api';
import type { Area, SessionUser } from './api';
import { listServers } from './serversApi';
import type { ServerItem } from './serversApi';
import { listGroups } from './groupsApi';
import type { GroupItem } from './groupsApi';
import DeviceForm from './DeviceForm';
import Devices from './Devices';
import { useLang } from './lang';
import { DV } from './devicesText';
import { MX } from './moreText';

export default function DeviceNew({ user }: { user: SessionUser }) {
  const navigate = useNavigate();
  const { lang } = useLang();
  const x = DV[lang];
  const g = MX[lang];
  const [areas, setAreas] = useState<Area[] | null>(null);
  const [servers, setServers] = useState<ServerItem[]>([]);
  const [groups, setGroups] = useState<GroupItem[]>([]);
  const back = () => navigate('/devices');

  useEffect(() => {
    let off = false;
    Promise.all([listAreas(), listServers(), listGroups()])
      .then(([a, s, gr]) => {
        if (off) return;
        setAreas(a.filter((i) => i.isActive));
        setServers(s);
        setGroups(gr);
      })
      .catch(() => {
        if (!off) setAreas([]);
      });
    return () => {
      off = true;
    };
  }, []);

  return (
    <>
      {areas && areas.length === 0 && <p className="banner" role="alert">{x.needArea}</p>}
      <Devices user={user} />
      {areas && areas.length > 0 && (
        <DeviceForm x={x} g={g} device={null} areas={areas} servers={servers} groups={groups} onClose={back} onSaved={back} />
      )}
    </>
  );
}