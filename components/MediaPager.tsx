import {useMediaSwipe} from "./useMediaSwipe";
import { ReelBreak } from "./ReelBreak";
import { useState } from "react";
import { Modal, FlatList, View } from "react-native";
import { PostCard } from "./PostCard";
import { mediaQueue } from "./playback";
import { isVideoMedia } from "./MediaPreview";
type Row = {
  id: string;
  authorId?: string;
  name: string;
  handle: string;
  image: string;
  images?: string[];
  text: string;
  createdAt?: string;
  authorImage?: string;
  verified?: boolean;
  views?: number | string;
  likes?: string | number;
  comments?: string | number;
  reposts?: string | number;
  liked?: boolean;
  likedByMe?: boolean;
};
export type Selection = {
  postId: string;
  mediaIndex: number;
  isVideo: boolean;
};
export function MediaPager({
  posts,
  start,
  close,
  avatar,
  onSeen,
  commenterAvatar,
}: {
  posts: Row[];
  start: Selection;
  close: () => void;
  avatar?: string;
  onSeen?: (id: string) => void;
  commenterAvatar?: string;
}) {
  // Freeze the order for this viewing session, including the author's scope.
  const [items] = useState(() => {
    const queue = mediaQueue(posts, start.isVideo, isVideoMedia);
    const i = queue.findIndex(
      (m) => m.post.id === start.postId && m.mediaIndex === start.mediaIndex,
    );
    const ordered = i > 0 ? queue.slice(i).concat(queue.slice(0, i)) : queue;
    const seen = new Set<string>();
    if (start.isVideo)
      return ordered.flatMap((m, j) =>
        (j + 1) % 5 === 0 ? [m, { ...m, mediaIndex: -1 }] : [m],
      );
    return ordered.filter((m) => {
      if (seen.has(m.post.id)) return false;
      seen.add(m.post.id);
      return true;
    });
  });
  const swipe=useMediaSwipe("y",items.length);
  const [active, setActive] = useState(0);
  const [height, setHeight] = useState(0);
  const [muted, setMuted] = useState(false);
  return (
    <Modal animationType="fade" statusBarTranslucent onRequestClose={close}>
      <View
        style={{ flex: 1, backgroundColor: "#101114" }}
        onLayout={(e) => setHeight(e.nativeEvent.layout.height)}
      >
        {height > 0 && (
          <FlatList
            keyboardShouldPersistTaps="handled"
            key={height}
            data={items}
            pagingEnabled
            {...swipe}
            decelerationRate="fast"
            initialScrollIndex={active}
            getItemLayout={(_, index) => ({
              index,
              length: height,
              offset: index * height,
            })}
            showsVerticalScrollIndicator={false}
            initialNumToRender={2}
            windowSize={3}
            keyExtractor={(i,index) =>
              i.post.id + "-" + i.mediaIndex + "-" + index
            }
            onScroll={(e) => {
              const i = Math.round(e.nativeEvent.contentOffset.y / height);
              if (items[i] && active !== i) {
                setActive(i);
                if (items[i].mediaIndex >= 0) onSeen?.(items[i].post.id);
              }
            }}
            scrollEventThrottle={16}
            renderItem={({ item, index }) => {
              const p = item.post;
              if (item.mediaIndex === -1)
                return (
                  <ReelBreak
                    active={active === index}
                    ordinal={Math.floor(index / 6)}
                    close={close}
                    height={height}
                    post={
                      posts.find((x) => x.image && !isVideoMedia(x.image)) || p
                    }
                  />
                );
              return (
                <View style={{ height }}>
                  <PostCard
                    postId={p.id}
                    authorId={p.authorId}
                    authorImage={p.authorImage || avatar}
                    commenterAvatar={commenterAvatar}
                    verified={p.verified}
                    createdAt={p.createdAt}
                    name={p.name}
                    handle={p.handle}
                    image={p.image}
                    images={p.images}
                    text={p.text}
                    views={p.views}
                    likes={String(p.likes ?? 0)}
                    comments={String(p.comments ?? 0)}
                    reposts={String(p.reposts ?? 0)}
                    initialLiked={p.liked ?? p.likedByMe}
                    viewerMedia={{
                      ...item,
                      onClose: close,
                      active: index === active,
                      muted,
                      setMuted,
                    }}
                  />
                </View>
              );
            }}
          />
        )}
      </View>
    </Modal>
  );
}
