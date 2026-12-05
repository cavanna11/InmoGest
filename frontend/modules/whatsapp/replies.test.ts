import { describe, expect, it } from 'vitest';
import { fillReply, filterReplies, findSlashQuery } from './replies.ts';

describe('atajo "/"', () => {
  it('se activa al principio o después de un espacio', () => {
    expect(findSlashQuery('/', 1)).toEqual({ start: 0, query: '' });
    expect(findSlashQuery('Te paso /hor', 12)).toEqual({ start: 8, query: 'hor' });
    expect(findSlashQuery('línea\n/h', 8)).toEqual({ start: 6, query: 'h' });
  });

  it('no se activa en links, fechas ni después de seguir escribiendo', () => {
    expect(findSlashQuery('https://seise', 13)).toBeNull();
    expect(findSlashQuery('12/05', 5)).toBeNull();
    expect(findSlashQuery('/horario ya', 11)).toBeNull();
  });
});

describe('respuestas guardadas', () => {
  const replies = [
    { id: '1', title: 'Requisitos', body: 'Para alquilar pedimos garantía y horario de contacto' },
    { id: '2', title: 'Horario', body: 'Atendemos de 9 a 18' },
    { id: '3', title: 'Dirección', body: 'Estamos en el centro' },
  ];

  it('filtra sin importar acentos y ordena primero por el nombre', () => {
    expect(filterReplies(replies, 'hor').map((reply) => reply.id)).toEqual(['2', '1']);
    expect(filterReplies(replies, 'direccion').map((reply) => reply.id)).toEqual(['3']);
    expect(filterReplies(replies, '')).toHaveLength(3);
    expect(filterReplies(replies, 'zzz')).toHaveLength(0);
  });

  it('completa el nombre solo si parece un nombre', () => {
    expect(fillReply('Hola {nombre}, ¿cómo va?', 'dora PRUEBA')).toBe('Hola Dora, ¿cómo va?');
    expect(fillReply('Hola {Nombre}, ¿cómo va?', '+54 9 11')).toBe('Hola, ¿cómo va?');
    expect(fillReply('Hola {nombre}', '')).toBe('Hola');
  });
});
