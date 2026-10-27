import { useNavigate } from 'react-router-dom';
import ServersPage from './ServersPage';
import { FormDialog } from './Servers';
import { useLang } from './lang';
import { SV } from './serversText';

export default function ServerNew() {
  const navigate = useNavigate();
  const { lang } = useLang();
  const x = SV[lang];
  const back = () => navigate('/servers');

  return (
    <>
      <ServersPage />
      <FormDialog x={x} server={null} onClose={back} onSaved={back} />
    </>
  );
}