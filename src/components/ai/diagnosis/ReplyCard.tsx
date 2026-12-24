import React from 'react';
import { delay } from '../deck/pieces';
import { CardTitle } from './CardTitle';

/** Lo que preguntó, y la respuesta. */
export const ReplyCard: React.FC<{ question: string; reply: string }> = ({ question, reply }) => (
  <div className="sem-lienzo dia-respuesta">
    <CardTitle lines={['Me', 'preguntaste']} />
    <blockquote className="sem-sube" style={delay(0.5)}>{question}</blockquote>
    <p className="dia-globo sem-sello" style={delay(1)}>{reply}</p>
  </div>
);
