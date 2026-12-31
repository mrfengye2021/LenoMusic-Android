import { officialLinks } from './officialLinks';

it('问题反馈指向当前项目仓库的 Issues', () => {
    expect(officialLinks.issues).toBe(
        'https://github.com/mrfengye2021/LenoMusic-Android/issues',
    );
});
