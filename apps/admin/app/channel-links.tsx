// 캠페인 이름을 넣으면 다섯 채널에 올릴 소개 사이트 링크를 만들고 복사하게 하는 부분
import { CHANNEL_LABELS, CHANNELS, channelLink } from '@starlit-days/shared';
import { useState } from 'react';

export function ChannelLinks({ siteOrigin }: { siteOrigin: string }) {
  const [campaign, setCampaign] = useState('');
  const [status, setStatus] = useState('');

  async function copy(label: string, url: string) {
    try {
      await navigator.clipboard.writeText(url);
      setStatus(`${label} 링크를 복사했습니다.`);
    } catch {
      setStatus('복사하지 못했습니다. 링크를 직접 선택해 복사해 주세요.');
    }
  }

  return (
    <section aria-labelledby="links-title">
      <h2 id="links-title">채널별 배포 링크</h2>
      <p className="note">
        같은 게시물을 채널마다 이 링크로 올리면 위 표에서 채널별로 셉니다.
        캠페인 이름은 게시물을 구분하려고 넣고, 비워 두어도 됩니다.
      </p>
      <label className="field">
        캠페인 이름
        <input
          type="text"
          value={campaign}
          maxLength={100}
          placeholder="예: 2026-11-launch"
          onChange={(event) => {
            setCampaign(event.target.value);
            setStatus('');
          }}
        />
      </label>
      <ul className="links">
        {CHANNELS.map((channel) => {
          const label = CHANNEL_LABELS[channel];
          const url = channelLink(siteOrigin, channel, campaign);
          return (
            <li key={channel}>
              <span className="link-label">{label}</span>
              <code className="link-url">{url}</code>
              <button
                type="button"
                className="button-quiet"
                aria-label={`${label} 링크 복사`}
                onClick={() => copy(label, url)}
              >
                복사
              </button>
            </li>
          );
        })}
      </ul>
      <p className="status" role="status">
        {status}
      </p>
    </section>
  );
}
